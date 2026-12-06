import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { sha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';

const schema = z.object({
  code: z.string().regex(/^\d{6}$/),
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
    if (!parsed.success) return jsonResponse({ error: 'Invalid 6-digit OTP format' }, 400);

    const { data: voter } = await supabaseAdmin
      .from('voters')
      .select('id, election_id')
      .eq('user_id', user.id)
      .maybeSingle();

    const { data: challenge } = await supabaseAdmin
      .from('otp_challenges')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!challenge) return jsonResponse({ error: 'No active OTP challenge. Request a new OTP.' }, 400);

    if (challenge.locked_until && new Date(challenge.locked_until).getTime() > Date.now()) {
      const waitSec = Math.ceil((new Date(challenge.locked_until).getTime() - Date.now()) / 1000);
      return jsonResponse({ error: `Account locked due to wrong OTPs. Try again in ${waitSec}s.`, locked_seconds: waitSec }, 423);
    }

    if (new Date(challenge.expires_at).getTime() < Date.now()) {
      return jsonResponse({ error: 'OTP expired. Request a new code.' }, 400);
    }

    const expectedHash = await sha256Hex(`${user.id}:${parsed.data.code}`);
    const match = timingSafeEqualHex(challenge.code_hash, expectedHash);

    if (!match) {
      const nextAttempts = challenge.attempts + 1;
      const lockedUntil = nextAttempts >= 3 ? new Date(Date.now() + 30 * 1000).toISOString() : null;
      await supabaseAdmin
        .from('otp_challenges')
        .update({ attempts: nextAttempts, locked_until: lockedUntil })
        .eq('id', challenge.id);

      const severity = nextAttempts >= 3 ? 'high' : nextAttempts === 2 ? 'medium' : 'low';
      await supabaseAdmin.from('security_events').insert({
        election_id: voter?.election_id ?? null,
        type: 'otp_fail',
        severity,
        message: nextAttempts >= 3
          ? '3 consecutive failed OTP attempts — voter login locked for 30s'
          : `Failed OTP attempt #${nextAttempts}`,
        simulated: false,
      });

      if (lockedUntil) {
        return jsonResponse({ error: '3 wrong OTP attempts. Locked for 30 seconds.', locked_seconds: 30 }, 423);
      }
      return jsonResponse({ error: `Incorrect OTP (${3 - nextAttempts} attempts left)` }, 401);
    }

    await supabaseAdmin
      .from('voters')
      .update({ otp_verified_at: new Date().toISOString() })
      .eq('user_id', user.id);

    return jsonResponse({ ok: true, verified_at: new Date().toISOString() });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
