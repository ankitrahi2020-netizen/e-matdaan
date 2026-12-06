import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { runSeed } from '../seed-demo/index.ts';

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
    if (!settings?.demo_mode) return jsonResponse({ error: 'Reset disabled when demo_mode is false' }, 403);

    const result = await runSeed(supabaseAdmin);
    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
