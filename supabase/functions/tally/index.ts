import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { decryptWithPrivateKey } from '../_shared/crypto.ts';

const schema = z.object({
  election_id: z.string().uuid(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return jsonResponse({ error: 'Invalid election_id' }, 400);
    const { election_id } = parsed.data;

    const { data: election } = await supabaseAdmin
      .from('elections')
      .select('id, status, live_results')
      .eq('id', election_id)
      .single();

    if (!election) return jsonResponse({ error: 'Election not found' }, 404);

    const { count: approvalsCount } = await supabaseAdmin
      .from('trustee_approvals')
      .select('*', { count: 'exact', head: true })
      .eq('election_id', election_id);
    const approvals = approvalsCount ?? 0;

    const canTally = election.live_results || (election.status === 'closed' && approvals >= 2);
    if (!canTally) {
      if (election.status !== 'closed' && !election.live_results) {
        return jsonResponse({ state: 'hidden', approvals, required: 2, electionStatus: election.status });
      }
      return jsonResponse({ state: 'awaiting_certification', approvals, required: 2, electionStatus: election.status });
    }

    const [{ data: secret }, { data: candidates }, { count: registeredCount }] = await Promise.all([
      supabaseAdmin.from('election_secrets').select('private_key_pkcs8').eq('election_id', election_id).single(),
      supabaseAdmin.from('candidates').select('id, name, party, symbol_emoji, is_nota, sort_order').eq('election_id', election_id).order('sort_order'),
      supabaseAdmin.from('voters').select('*', { count: 'exact', head: true }).eq('election_id', election_id),
    ]);

    if (!secret || !candidates) return jsonResponse({ error: 'Election data incomplete' }, 500);

    // Fetch active ballot blocks with pagination (skip idx = 0 genesis)
    const counts: Record<string, number> = {};
    const validIds = new Set(candidates.map((c) => c.id));
    for (const c of candidates) counts[c.id] = 0;

    let spoiled = 0;
    let totalVotesCast = 0;
    let from = 0;
    const pageSize = 1000;

    while (true) {
      const { data: blocks, error } = await supabaseAdmin
        .from('ballot_blocks')
        .select('idx, ciphertext')
        .eq('election_id', election_id)
        .eq('status', 'active')
        .gt('idx', 0)
        .order('idx')
        .range(from, from + pageSize - 1);

      if (error) throw new Error(error.message);
      if (!blocks || blocks.length === 0) break;

      for (const b of blocks) {
        totalVotesCast++;
        try {
          const raw = await decryptWithPrivateKey(secret.private_key_pkcs8, b.ciphertext);
          const payload = JSON.parse(raw);
          if (payload?.candidateId && validIds.has(payload.candidateId)) {
            counts[payload.candidateId] = (counts[payload.candidateId] ?? 0) + 1;
          } else {
            spoiled++;
          }
        } catch {
          spoiled++;
        }
      }

      if (blocks.length < pageSize) break;
      from += pageSize;
    }

    const notaCandidate = candidates.find((c) => c.is_nota);
    const totalRegistered = registeredCount ?? 0;

    return jsonResponse({
      state: 'ready',
      electionStatus: election.status,
      approvals,
      requiredApprovals: 2,
      totalRegistered,
      totalVotesCast,
      turnoutPercent: totalRegistered > 0 ? Math.round((totalVotesCast / totalRegistered) * 1000) / 10 : 0,
      notaVotes: notaCandidate ? counts[notaCandidate.id] ?? 0 : 0,
      spoiledVotes: spoiled,
      candidates: candidates.map((c) => ({
        candidateId: c.id,
        name: c.name,
        party: c.party,
        symbolEmoji: c.symbol_emoji,
        isNota: c.is_nota,
        votes: counts[c.id] ?? 0,
      })),
      computedAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
