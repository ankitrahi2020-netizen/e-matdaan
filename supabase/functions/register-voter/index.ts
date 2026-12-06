import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { sha256Hex } from '../_shared/crypto.ts';

const schema = z.object({
  voter_code: z.string().trim().min(4).max(32),
  aadhaar_last4: z.string().regex(/^\d{4}$/),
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
    if (!parsed.success) return jsonResponse({ error: 'Not found in electoral roll' }, 400);

    const voterCode = parsed.data.voter_code.toUpperCase();
    const expectedHash = await sha256Hex(`${parsed.data.aadhaar_last4}${voterCode}`);

    const { data: voter } = await supabaseAdmin
      .from('voters')
      .select('id, election_id, voter_code, full_name, aadhaar_last4_hash, user_id')
      .eq('voter_code', voterCode)
      .maybeSingle();

    // Generic error to prevent enumeration of which field failed
    if (!voter || voter.user_id !== null || voter.aadhaar_last4_hash !== expectedHash) {
      return jsonResponse({ error: 'Not found in electoral roll' }, 400);
    }

    const { error: updErr } = await supabaseAdmin
      .from('voters')
      .update({
        user_id: user.id,
        registered_at: new Date().toISOString(),
        biometric_enrolled: true,
      })
      .eq('id', voter.id)
      .is('user_id', null);

    if (updErr) return jsonResponse({ error: 'Not found in electoral roll' }, 400);

    await supabaseAdmin
      .from('user_roles')
      .upsert({ user_id: user.id, role: 'voter' }, { onConflict: 'user_id,role' });

    await supabaseAdmin.from('audit_logs').insert({
      election_id: voter.election_id,
      actor_id: user.id,
      actor_role: 'voter',
      event_type: 'voter_registered',
      details: { masked_code: voterCode.slice(0, 5) + '***' + voterCode.slice(-2) },
    });

    return jsonResponse({
      ok: true,
      voter: { id: voter.id, voter_code: voter.voter_code, full_name: voter.full_name },
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
