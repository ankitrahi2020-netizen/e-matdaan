import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex } from '../_shared/crypto.ts';

const schema = z.object({
  election_id: z.string().uuid(),
  ciphertext: z.string().min(16).max(2048),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResponse({ error: 'Authentication required' }, 401);

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const { data: { user }, error: userErr } = await supabaseAdmin.auth.getUser(authHeader.replace('Bearer ', ''));
    if (userErr || !user) return jsonResponse({ error: 'Invalid session' }, 401);

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return jsonResponse({ error: 'Invalid ballot payload' }, 400);

    const { election_id, ciphertext } = parsed.data;

    const { data: voter } = await supabaseAdmin
      .from('voters')
      .select('id, election_id, registered_at, otp_verified_at, cast_count')
      .eq('user_id', user.id)
      .eq('election_id', election_id)
      .maybeSingle();

    if (!voter || !voter.registered_at) {
      return jsonResponse({ error: 'Voter not registered for this election' }, 403);
    }

    if (!voter.otp_verified_at || Date.now() - new Date(voter.otp_verified_at).getTime() > 15 * 60 * 1000) {
      return jsonResponse({ error: 'OTP verification expired (>15 mins). Please verify OTP again.' }, 401);
    }

    if ((voter.cast_count ?? 0) >= 5) {
      return jsonResponse({ error: 'Maximum of 5 ballot casts per voter exceeded' }, 429);
    }

    const { data: election } = await supabaseAdmin
      .from('elections')
      .select('status, starts_at, ends_at, allow_revote')
      .eq('id', election_id)
      .single();

    if (!election || election.status !== 'open' || Date.now() > new Date(election.ends_at).getTime()) {
      await supabaseAdmin.from('security_events').insert({
        election_id,
        type: 'post_close_attempt',
        severity: 'high',
        message: 'Ballot submission attempted after election closed',
        simulated: false,
      });
      return jsonResponse({ error: 'Election is closed' }, 403);
    }

    const { data: secret } = await supabaseAdmin
      .from('election_secrets')
      .select('pepper')
      .eq('election_id', election_id)
      .single();

    if (!secret) return jsonResponse({ error: 'Election cryptographic setup missing' }, 500);

    // Server computes pseudonym with secret pepper; client never sees pepper
    const pseudonym = await hmacSha256Hex(secret.pepper, `${voter.id}${election_id}`);

    // Detect vote burst (> 3 casts within 60 seconds by same pseudonym)
    const sixtySecAgo = Date.now() - 60 * 1000;
    const { count: burstCount } = await supabaseAdmin
      .from('ballot_blocks')
      .select('*', { count: 'exact', head: true })
      .eq('election_id', election_id)
      .eq('pseudonym', pseudonym)
      .gte('ts_ms', sixtySecAgo);

    if ((burstCount ?? 0) >= 3) {
      await supabaseAdmin.from('security_events').insert({
        election_id,
        type: 'vote_burst',
        severity: 'medium',
        message: 'Rapid re-vote burst (>3 casts in 60s) detected for a single pseudonym',
        simulated: false,
      });
    }

    const { data: appended, error: appErr } = await supabaseAdmin.rpc('append_ballot', {
      p_election_id: election_id,
      p_voter_id: voter.id,
      p_pseudonym: pseudonym,
      p_ciphertext: ciphertext,
    });

    if (appErr || !appended?.[0]) {
      return jsonResponse({ error: appErr?.message ?? 'Failed to record ballot' }, 400);
    }

    const block = appended[0];
    return jsonResponse({
      ok: true,
      idx: block.idx,
      hash: block.hash,
      prevHash: block.prev_hash,
      ts_ms: block.ts_ms,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
