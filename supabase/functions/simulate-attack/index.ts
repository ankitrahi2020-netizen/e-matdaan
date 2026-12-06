import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const schema = z.object({
  type: z.enum(['ddos', 'otp_bruteforce', 'tamper', 'restore']),
  election_id: z.string().uuid().optional(),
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
    const { data: { user } } = await supabaseAdmin.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return jsonResponse({ error: 'Invalid session' }, 401);

    const { data: roleRow } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();
    if (!roleRow) return jsonResponse({ error: 'Forbidden: admin role required' }, 403);

    const { data: settings } = await supabaseAdmin.from('app_settings').select('demo_mode').eq('id', 1).single();
    if (!settings?.demo_mode) return jsonResponse({ error: 'Attack simulator disabled outside demo_mode' }, 403);

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return jsonResponse({ error: 'Invalid simulation type' }, 400);

    const { type } = parsed.data;
    let electionId = parsed.data.election_id;
    if (!electionId) {
      const { data: e } = await supabaseAdmin.from('elections').select('id').limit(1).single();
      electionId = e?.id;
    }

    if (type === 'ddos') {
      await supabaseAdmin.from('server_nodes').update({ status: 'down' }).eq('id', 'node-1');
      await supabaseAdmin.from('security_events').insert({
        election_id: electionId ?? null,
        type: 'ddos_spike',
        severity: 'high',
        message: 'Simulated DDoS spike: Node 1 taken offline; traffic failed over automatically to Node 2 & Node 3.',
        simulated: true,
      });
    } else if (type === 'otp_bruteforce') {
      await supabaseAdmin.from('security_events').insert({
        election_id: electionId ?? null,
        type: 'otp_bruteforce_sim',
        severity: 'high',
        message: 'Simulated OTP brute-force burst (24 attempts/min from single subnet); rate limiter engaged.',
        simulated: true,
      });
    } else if (type === 'tamper') {
      await supabaseAdmin.from('security_events').insert({
        election_id: electionId ?? null,
        type: 'ballot_tamper_sim',
        severity: 'high',
        message: 'Simulated tampering alert: ledger integrity check flagged modified block ciphertext.',
        simulated: true,
      });
    } else if (type === 'restore') {
      await supabaseAdmin.from('server_nodes').update({ status: 'up' }).in('id', ['node-1', 'node-2', 'node-3']);
      await supabaseAdmin.from('security_events').insert({
        election_id: electionId ?? null,
        type: 'nodes_restored',
        severity: 'low',
        message: 'All redundant server nodes restored to healthy status.',
        simulated: true,
      });
    }

    await supabaseAdmin.from('audit_logs').insert({
      election_id: electionId ?? null,
      actor_id: user.id,
      actor_role: 'admin',
      event_type: `simulate_${type}`,
      details: { simulated: true },
    });

    return jsonResponse({ ok: true, type });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
