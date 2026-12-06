import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  encryptWithPublicKey,
  generateElectionRsaKeyPair,
  hmacSha256Hex,
  sha256Hex,
} from '../_shared/crypto.ts';

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara', 'Pari', 'Myra', 'Riya', 'Kavya', 'Navya',
  'Rohan', 'Karan', 'Siddharth', 'Vikram', 'Nikhil', 'Pooja', 'Sneha', 'Meera', 'Divya', 'Neha',
];
const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Nair', 'Gupta', 'Singh', 'Mehta', 'Desai', 'Joshi', 'Kulkarni',
  'Reddy', 'Iyer', 'Choudhary', 'Mishra', 'Tiwari', 'Yadav', 'Bose', 'Das', 'Banerjee', 'Rao',
];

export async function runSeed(supabaseAdmin: ReturnType<typeof createClient>) {
  // Wipe existing demo tables cleanly when reseeding
  await supabaseAdmin.from('tamper_backups').delete().neq('block_id', '00000000-0000-0000-0000-000000000000');
  await supabaseAdmin.from('ballot_blocks').delete().neq('idx', -1);
  await supabaseAdmin.from('trustee_approvals').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabaseAdmin.from('voters').delete().neq('voter_code', '');
  await supabaseAdmin.from('candidates').delete().neq('name', '');
  await supabaseAdmin.from('election_secrets').delete().neq('pepper', '');
  await supabaseAdmin.from('elections').delete().neq('title', '');
  await supabaseAdmin.from('security_events').delete().neq('type', '');
  await supabaseAdmin.from('audit_logs').delete().neq('event_type', '');

  // Ensure 3 server nodes are UP
  await supabaseAdmin.from('server_nodes').upsert([
    { id: 'node-1', name: 'Node 1 — Mumbai Primary', status: 'up' },
    { id: 'node-2', name: 'Node 2 — Delhi Failover', status: 'up' },
    { id: 'node-3', name: 'Node 3 — Bengaluru Edge', status: 'up' },
  ]);

  // 1. RSA-OAEP 2048 key pair + 32-byte random pepper
  const { publicKeySpkiBase64, privateKeyPkcs8Base64 } = await generateElectionRsaKeyPair();
  const pepperBytes = new Uint8Array(32);
  crypto.getRandomValues(pepperBytes);
  const pepper = Array.from(pepperBytes).map((b) => b.toString(16).padStart(2, '0')).join('');

  const startsAt = new Date().toISOString();
  const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // 2. Election
  const { data: election, error: elecErr } = await supabaseAdmin
    .from('elections')
    .insert({
      title: 'Student Council Election 2026',
      post: 'President',
      status: 'open',
      starts_at: startsAt,
      ends_at: endsAt,
      allow_revote: true,
      live_results: true,
      public_key: publicKeySpkiBase64,
    })
    .select()
    .single();
  if (elecErr || !election) throw new Error(elecErr?.message ?? 'Failed to create election');

  // 3. Secrets
  const { error: secErr } = await supabaseAdmin.from('election_secrets').insert({
    election_id: election.id,
    private_key_pkcs8: privateKeyPkcs8Base64,
    pepper,
  });
  if (secErr) throw new Error(secErr.message);

  // 4. Candidates (4 + NOTA)
  const { data: candidates, error: candErr } = await supabaseAdmin
    .from('candidates')
    .insert([
      {
        election_id: election.id,
        name: 'Aarav Kulkarni',
        party: 'Campus Progress Alliance',
        symbol_emoji: '🌱',
        manifesto: '24x7 library access, high-speed campus Wi-Fi, and transparent club funding.',
        is_nota: false,
        sort_order: 1,
      },
      {
        election_id: election.id,
        name: 'Meera Krishnan',
        party: 'Student Innovation Front',
        symbol_emoji: '💡',
        manifesto: 'Peer mentorship labs, hackathon micro-grants, and mental wellness cells.',
        is_nota: false,
        sort_order: 2,
      },
      {
        election_id: election.id,
        name: 'Kabir Deshmukh',
        party: 'United Scholars Forum',
        symbol_emoji: '📘',
        manifesto: 'Subsidized hostel dining, accessible ramps across blocks, and placement prep.',
        is_nota: false,
        sort_order: 3,
      },
      {
        election_id: election.id,
        name: 'Zoya Siddiqui',
        party: 'Green & Inclusive Collective',
        symbol_emoji: '🕊️',
        manifesto: 'Zero-waste campus, solar shuttles, and safer late-evening transit.',
        is_nota: false,
        sort_order: 4,
      },
      {
        election_id: election.id,
        name: 'None of the Above (NOTA)',
        party: 'Independent Choice',
        symbol_emoji: '🚫',
        manifesto: 'Record an active vote rejecting all listed candidates.',
        is_nota: true,
        sort_order: 5,
      },
    ])
    .select()
    .order('sort_order');
  if (candErr || !candidates) throw new Error(candErr?.message ?? 'Failed to create candidates');

  // 5. Genesis block (idx 0, prev_hash 64 zeros, pseudonym 'GENESIS', ciphertext 'GENESIS')
  const genesisTs = Date.now();
  const genesisPrev = '0'.repeat(64);
  const genesisHash = await sha256Hex(`0|${genesisTs}|GENESIS|GENESIS|${genesisPrev}`);
  const { error: genErr } = await supabaseAdmin.from('ballot_blocks').insert({
    election_id: election.id,
    idx: 0,
    ts_ms: genesisTs,
    pseudonym: 'GENESIS',
    ciphertext: 'GENESIS',
    prev_hash: genesisPrev,
    hash: genesisHash,
    status: 'active',
  });
  if (genErr) throw new Error(genErr.message);

  // 6. Auth users: admin, 3 trustees, 5 pre-linked demo voters
  async function ensureAuthUser(email: string, password: string, role: 'admin' | 'trustee' | 'voter') {
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    let user = listData?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!user) {
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !created.user) throw new Error(error?.message ?? `Failed to create ${email}`);
      user = created.user;
    }
    await supabaseAdmin.from('user_roles').upsert({ user_id: user.id, role }, { onConflict: 'user_id,role' });
    return user;
  }

  await ensureAuthUser('admin@ematdaan.demo', 'Admin@123', 'admin');
  await ensureAuthUser('trustee1@ematdaan.demo', 'Trustee@123', 'trustee');
  await ensureAuthUser('trustee2@ematdaan.demo', 'Trustee@123', 'trustee');
  await ensureAuthUser('trustee3@ematdaan.demo', 'Trustee@123', 'trustee');

  const demoVoterUsers = [];
  for (let i = 1; i <= 5; i++) {
    demoVoterUsers.push(await ensureAuthUser(`voter${i}@ematdaan.demo`, 'Voter@123', 'voter'));
  }

  // 7. Create 60 roll entries (EMD1000001..EMD1000060). Last 4 digits = last 4 of Voter ID.
  // Entries 1..30 are pre-voted; 31..35 are linked to voter1..voter5 (NOT voted); 36..60 unclaimed.
  const voterRows = [];
  for (let i = 1; i <= 60; i++) {
    const numStr = String(i).padStart(4, '0');
    const voterCode = `EMD100${numStr}`;
    const last4 = voterCode.slice(-4);
    const aadhaarHash = await sha256Hex(`${last4}${voterCode}`);
    const fullName = `${FIRST_NAMES[(i - 1) % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;
    const isPreVoted = i <= 30;
    const isLinkedDemo = i >= 31 && i <= 35;

    voterRows.push({
      election_id: election.id,
      voter_code: voterCode,
      full_name: fullName,
      aadhaar_last4_hash: aadhaarHash,
      user_id: isLinkedDemo ? demoVoterUsers[i - 31].id : null,
      registered_at: isPreVoted || isLinkedDemo ? new Date(Date.now() - 86400000).toISOString() : null,
      biometric_enrolled: isPreVoted || isLinkedDemo,
      has_voted: false,
    });
  }

  const { data: insertedVoters, error: vErr } = await supabaseAdmin
    .from('voters')
    .insert(voterRows)
    .select()
    .order('voter_code');
  if (vErr || !insertedVoters) throw new Error(vErr?.message ?? 'Failed to insert voters');

  // 8. Cast 30 pre-cast votes through append_ballot
  for (let i = 0; i < 30; i++) {
    const voter = insertedVoters[i];
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const nonce = crypto.randomUUID();
    const plaintext = JSON.stringify({ candidateId: picked.id, nonce });
    const ciphertext = await encryptWithPublicKey(publicKeySpkiBase64, plaintext);
    const pseudonym = await hmacSha256Hex(pepper, `${voter.id}${election.id}`);

    const { error: appErr } = await supabaseAdmin.rpc('append_ballot', {
      p_election_id: election.id,
      p_voter_id: voter.id,
      p_pseudonym: pseudonym,
      p_ciphertext: ciphertext,
    });
    if (appErr) throw new Error(appErr.message);
  }

  await supabaseAdmin.from('app_settings').update({ initialized: true, updated_at: new Date().toISOString() }).eq('id', 1);
  return { electionId: election.id, seededVoters: 60, seededVotes: 30 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { data: settings } = await supabaseAdmin.from('app_settings').select('*').eq('id', 1).single();
    if (settings?.initialized) {
      if (!settings.demo_mode) {
        return jsonResponse({ error: 'Seed disabled when demo_mode is false' }, 403);
      }
      const authHeader = req.headers.get('Authorization');
      if (!authHeader) return jsonResponse({ error: 'Admin authorization required after initialization' }, 401);
      const token = authHeader.replace('Bearer ', '');
      const { data: { user } } = await supabaseAdmin.auth.getUser(token);
      if (!user) return jsonResponse({ error: 'Invalid session' }, 401);
      const { data: roleRow } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .maybeSingle();
      if (!roleRow) return jsonResponse({ error: 'Forbidden: admin role required' }, 403);
    }

    const result = await runSeed(supabaseAdmin);
    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
