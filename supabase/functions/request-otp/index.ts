import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { sha256Hex } from '../_shared/crypto.ts';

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

    const { data: voter } = await supabaseAdmin
      .from('voters')
      .select('id, election_id, registered_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!voter || !voter.registered_at) {
      return jsonResponse({ error: 'Only registered voters can request an OTP' }, 403);
    }

    // Rate limit: max 3 OTP requests per 10 minutes
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from('otp_challenges')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', tenMinAgo);

    if ((count ?? 0) >= 3) {
      return jsonResponse({ error: 'Rate limit exceeded: max 3 OTP requests per 10 minutes' }, 429);
    }

    // Generate cryptographically random 6-digit OTP
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const code = String(100000 + (buf[0] % 900000));
    const codeHash = await sha256Hex(`${user.id}:${code}`);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    await supabaseAdmin.from('otp_challenges').insert({
      user_id: user.id,
      code_hash: codeHash,
      expires_at: expiresAt,
    });

    const { data: settings } = await supabaseAdmin.from('app_settings').select('demo_mode').eq('id', 1).single();

    if (settings?.demo_mode) {
      return jsonResponse({ ok: true, expires_in_seconds: 300, demo_code: code });
    }
    // TODO: Production SMS/email OTP delivery integration (never return OTP in non-demo mode)
    return jsonResponse({ ok: true, expires_in_seconds: 300 });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
