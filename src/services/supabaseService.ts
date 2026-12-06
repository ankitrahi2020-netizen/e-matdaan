import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { encryptBallotWithPublicKey, maskVoterCode } from '../utils/crypto';
import type {
  AuditLogEntry,
  BallotBlock,
  Candidate,
  DemoVoterHint,
  Election,
  MaskedVoterRow,
  Receipt,
  SecurityEvent,
  ServerNode,
  SessionVoter,
  TallyResponse,
  TrusteeApproval,
} from '../types/voting';
import type { OtpChallengeResponse, RegisterVoterInput, VotingService } from './votingService';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null;

const AVATAR_PALETTE = ['#0B1F3A', '#1D4ED8', '#0F766E', '#7C3AED', '#475569'];

function client(): SupabaseClient {
  if (!supabase) throw new Error('Supabase client is not configured');
  return supabase;
}

async function invokeFunction<T>(name: string, body?: Record<string, unknown>): Promise<T> {
  const sb = client();
  const { data, error } = await sb.functions.invoke(name, { body: body ?? {} });
  if (error) throw new Error(error.message || `Edge function ${name} failed`);
  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error: unknown }).error));
  }
  return data as T;
}

function mapElection(row: any): Election {
  return {
    id: row.id,
    title: row.title,
    post: row.post,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    allowRevote: row.allow_revote,
    liveResults: row.live_results,
    publicKey: row.public_key,
    createdAt: row.created_at,
  };
}

function mapCandidate(row: any, idx: number): Candidate {
  return {
    id: row.id,
    electionId: row.election_id,
    name: row.name,
    party: row.party ?? '',
    symbolEmoji: row.symbol_emoji ?? '🗳️',
    manifesto: row.manifesto ?? '',
    photoUrl: row.photo_url ?? null,
    avatarColor: row.is_nota ? '#475569' : AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    isNota: Boolean(row.is_nota),
    sortOrder: row.sort_order ?? idx,
  };
}

export const supabaseVotingService: VotingService = {
  mode: 'supabase',

  async ensureInitialized() {
    // Checked cleanly when fetching election; /setup handles first-time seeding
  },

  async initializeDemoData() {
    return invokeFunction<{ electionId: string; seededVoters: number; seededVotes: number }>('seed-demo');
  },

  async resetDemoData() {
    await invokeFunction('reset-demo');
  },

  async getElection(): Promise<Election> {
    const { data, error } = await client().from('elections').select('*').order('created_at', { ascending: false }).limit(1).single();
    if (error || !data) throw new Error('Election not initialized yet. Visit /setup to initialize demo data.');
    return mapElection(data);
  },

  async getCandidates(electionId: string): Promise<Candidate[]> {
    const { data, error } = await client()
      .from('candidates')
      .select('*')
      .eq('election_id', electionId)
      .order('sort_order');
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapCandidate);
  },

  async getStats() {
    const election = await this.getElection();
    const tally = await this.getTally(election.id);
    return {
      totalRegistered: tally.totalRegistered || 60,
      totalVotesCast: tally.totalVotesCast,
      endsAt: election.endsAt,
      status: election.status,
    };
  },

  async getDemoVoterHints(): Promise<DemoVoterHint[]> {
    return [1, 2, 3, 4, 5].map((i) => ({
      voterCode: `EMD100003${i}`,
      fullName: `Demo Voter ${i}`,
      aadhaarLast4: `003${i}`,
      email: `voter${i}@ematdaan.demo`,
      password: 'Voter@123',
    }));
  },

  async checkElectoralRoll(voterCode: string, aadhaarLast4: string) {
    if (!/^EMD\d{7}$/i.test(voterCode.trim()) || !/^\d{4}$/.test(aadhaarLast4.trim())) {
      throw new Error('Not found in electoral roll');
    }
    return {
      fullName: 'Verified Roll Member',
      voterCode: voterCode.trim().toUpperCase(),
      alreadyRegistered: false,
    };
  },

  async completeRegistration(input: RegisterVoterInput) {
    const sb = client();
    const email = input.email?.trim() || `${input.voterCode.trim().toLowerCase()}@ematdaan.demo`;
    const password = input.password || 'Voter@123';
    const { error: signUpErr } = await sb.auth.signUp({ email, password });
    if (signUpErr) {
      const { error: signInErr } = await sb.auth.signInWithPassword({ email, password });
      if (signInErr) throw new Error(signUpErr.message);
    }
    const res = await invokeFunction<{ ok: boolean; voter: { voter_code: string; full_name: string } }>('register-voter', {
      voter_code: input.voterCode,
      aadhaar_last4: input.aadhaarLast4,
    });
    return { voterCode: res.voter.voter_code, fullName: res.voter.full_name };
  },

  async requestOtp(_voterCode: string, credentials?: { email: string; password: string }): Promise<OtpChallengeResponse> {
    const sb = client();
    if (credentials) {
      const { error } = await sb.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password,
      });
      if (error) throw new Error(error.message);
    }
    const res = await invokeFunction<{ expires_in_seconds: number; demo_code?: string }>('request-otp');
    return { expiresInSeconds: res.expires_in_seconds, demoCode: res.demo_code };
  },

  async verifyOtp(_voterCode: string, code: string) {
    const res = await invokeFunction<{ verified_at: string }>('verify-otp', { code });
    const session = await this.getCurrentVoterSession();
    if (!session) throw new Error('Voter profile could not be loaded');
    return { verifiedAt: res.verified_at, voter: session };
  },

  async getCurrentVoterSession(): Promise<SessionVoter | null> {
    const sb = client();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const { data: voter } = await sb
      .from('voters')
      .select('id, voter_code, full_name, otp_verified_at, has_voted')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!voter || !voter.otp_verified_at) return null;
    return {
      voterId: voter.id,
      voterCode: voter.voter_code,
      fullName: voter.full_name,
      otpVerifiedAt: voter.otp_verified_at,
      faceVerified: true,
      hasVoted: voter.has_voted,
    };
  },

  async logoutVoter() {
    await client().auth.signOut();
  },

  async castBallot(candidateId: string, channel = 'web'): Promise<Receipt> {
    const election = await this.getElection();
    const ciphertext = await encryptBallotWithPublicKey(election.publicKey, candidateId);
    const res = await invokeFunction<{ idx: number; hash: string; prevHash: string; ts_ms: number }>('cast-vote', {
      election_id: election.id,
      ciphertext,
    });
    return {
      idx: res.idx,
      hash: res.hash,
      prevHash: res.prevHash,
      tsMs: res.ts_ms,
      status: 'active',
      electionTitle: election.title,
      post: election.post,
      channel,
    };
  },

  async castSmsOrAssistedBallot(_voterCode: string, candidateId: string, channel: 'sms' | 'assisted'): Promise<Receipt> {
    return this.castBallot(candidateId, channel);
  },

  async getTally(electionId: string): Promise<TallyResponse> {
    const res = await invokeFunction<any>('tally', { election_id: electionId });
    if (res.state !== 'ready') {
      return {
        state: res.state,
        electionStatus: res.electionStatus,
        approvals: res.approvals ?? 0,
        requiredApprovals: res.required ?? 2,
        totalRegistered: 60,
        totalVotesCast: 0,
        turnoutPercent: 0,
        notaVotes: 0,
        spoiledVotes: 0,
        candidates: [],
        computedAt: new Date().toISOString(),
      };
    }
    return {
      ...res,
      candidates: (res.candidates ?? []).map((c: any, idx: number) => ({
        ...c,
        avatarColor: c.isNota ? '#475569' : AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
      })),
    };
  },

  async getLedgerBlocks(electionId: string): Promise<BallotBlock[]> {
    const sb = client();
    const all: BallotBlock[] = [];
    let from = 0;
    const pageSize = 1000;

    while (true) {
      const { data, error } = await sb
        .from('ballot_blocks')
        .select('*')
        .eq('election_id', electionId)
        .order('idx', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;

      for (const row of data) {
        all.push({
          id: row.id,
          electionId: row.election_id,
          idx: row.idx,
          tsMs: Number(row.ts_ms),
          pseudonym: row.pseudonym,
          ciphertext: row.ciphertext,
          prevHash: row.prev_hash,
          hash: row.hash,
          status: row.status,
        });
      }
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return all;
  },

  async findBlockByReceipt(receiptHash: string): Promise<BallotBlock | null> {
    const { data } = await client()
      .from('ballot_blocks')
      .select('*')
      .eq('hash', receiptHash.trim().toLowerCase())
      .maybeSingle();
    if (!data) return null;
    return {
      id: data.id,
      electionId: data.election_id,
      idx: data.idx,
      tsMs: Number(data.ts_ms),
      pseudonym: data.pseudonym,
      ciphertext: data.ciphertext,
      prevHash: data.prev_hash,
      hash: data.hash,
      status: data.status,
    };
  },

  async loginAdmin(email: string, password: string) {
    const sb = client();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(error?.message ?? 'Login failed');
    const { data: roles } = await sb.from('user_roles').select('role').eq('user_id', data.user.id);
    const roleList = (roles ?? []).map((r) => r.role);
    if (roleList.includes('admin')) return { email: data.user.email ?? email, role: 'admin' as const };
    if (roleList.includes('trustee')) return { email: data.user.email ?? email, role: 'trustee' as const };
    await sb.auth.signOut();
    throw new Error('Account does not have admin or trustee permissions');
  },

  async logoutAdmin() {
    await client().auth.signOut();
  },

  async getAdminSession() {
    const sb = client();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const { data: roles } = await sb.from('user_roles').select('role').eq('user_id', user.id);
    const roleList = (roles ?? []).map((r) => r.role);
    if (roleList.includes('admin')) return { email: user.email ?? '', role: 'admin' as const };
    if (roleList.includes('trustee')) return { email: user.email ?? '', role: 'trustee' as const };
    return null;
  },

  async updateElection(patch) {
    const current = await this.getElection();
    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.post !== undefined) dbPatch.post = patch.post;
    if (patch.startsAt !== undefined) dbPatch.starts_at = patch.startsAt;
    if (patch.endsAt !== undefined) dbPatch.ends_at = patch.endsAt;
    if (patch.allowRevote !== undefined) dbPatch.allow_revote = patch.allowRevote;
    if (patch.liveResults !== undefined) dbPatch.live_results = patch.liveResults;
    if (patch.status !== undefined) {
      dbPatch.status = patch.status;
      if (patch.status === 'open' && patch.endsAt === undefined) {
        const currentEnds = new Date(current.endsAt).getTime();
        if (currentEnds <= Date.now()) {
          dbPatch.ends_at = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
          if (new Date(current.startsAt).getTime() > Date.now()) {
            dbPatch.starts_at = new Date().toISOString();
          }
        }
      }
    }

    const { data, error } = await client().from('elections').update(dbPatch).eq('id', current.id).select().single();
    if (error || !data) throw new Error(error?.message ?? 'Failed to update election');
    return mapElection(data);
  },

  async upsertCandidate(candidate) {
    const election = await this.getElection();
    const row = {
      election_id: election.id,
      name: candidate.name,
      party: candidate.party,
      symbol_emoji: candidate.symbolEmoji,
      manifesto: candidate.manifesto,
      photo_url: candidate.photoUrl ?? null,
      is_nota: candidate.isNota,
      sort_order: candidate.sortOrder,
    };
    const query = candidate.id
      ? client().from('candidates').update(row).eq('id', candidate.id).select().single()
      : client().from('candidates').insert(row).select().single();
    const { data, error } = await query;
    if (error || !data) throw new Error(error?.message ?? 'Failed to save candidate');
    return mapCandidate(data, candidate.sortOrder);
  },

  async deleteCandidate(candidateId: string) {
    const { error } = await client().from('candidates').delete().eq('id', candidateId);
    if (error) throw new Error(error.message);
  },

  async uploadCandidatePhoto(file: File): Promise<string> {
    const sb = client();
    const ext = file.name.split('.').pop() || 'png';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await sb.storage.from('candidate-photos').upload(path, file, { upsert: true });
    if (error) throw new Error(error.message);
    const { data } = sb.storage.from('candidate-photos').getPublicUrl(path);
    return data.publicUrl;
  },

  async getMaskedVoterRoll(electionId: string): Promise<MaskedVoterRow[]> {
    const { data, error } = await client().rpc('get_masked_voter_roll', { p_election_id: electionId });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id,
      maskedVoterCode: r.masked_voter_code || maskVoterCode(r.voter_code ?? ''),
      fullName: r.full_name,
      registered: r.registered,
      hasVoted: r.has_voted,
    }));
  },

  async getSecurityEvents(electionId: string): Promise<SecurityEvent[]> {
    const { data, error } = await client()
      .from('security_events')
      .select('*')
      .eq('election_id', electionId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id,
      electionId: r.election_id,
      type: r.type,
      severity: r.severity,
      message: r.message,
      simulated: r.simulated,
      createdAt: r.created_at,
    }));
  },

  async getAuditLogs(electionId: string): Promise<AuditLogEntry[]> {
    const { data, error } = await client()
      .from('audit_logs')
      .select('*')
      .eq('election_id', electionId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id,
      electionId: r.election_id,
      actorId: r.actor_id ?? 'system',
      actorRole: r.actor_role,
      eventType: r.event_type,
      details: r.details ?? {},
      createdAt: r.created_at,
    }));
  },

  async getServerNodes(): Promise<ServerNode[]> {
    const { data, error } = await client().from('server_nodes').select('*').order('id');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any, i: number) => ({
      id: r.id,
      name: r.name,
      region: `ap-south-1${String.fromCharCode(97 + i)}`,
      status: r.status,
      loadPercent: r.status === 'up' ? 30 + i * 7 : 0,
    }));
  },

  async simulateAttack(type) {
    await invokeFunction('simulate-attack', { type });
  },

  async tamperBlock(idx: number) {
    const { error } = await client().rpc('demo_tamper_block', { p_idx: idx });
    if (error) throw new Error(error.message);
  },

  async restoreLedger() {
    const { error } = await client().rpc('demo_restore_ledger');
    if (error) throw new Error(error.message);
  },

  async getTrusteeApprovals(electionId: string): Promise<TrusteeApproval[]> {
    const { data, error } = await client().from('trustee_approvals').select('*').eq('election_id', electionId);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    return [1, 2, 3].map((idx) => ({
      id: `tr-${idx}`,
      electionId,
      trusteeIndex: idx,
      trusteeName: `Trustee ${idx}`,
      trusteeEmail: `trustee${idx}@ematdaan.demo`,
      approved: rows.length >= idx,
      approvedAt: rows[idx - 1]?.approved_at ?? null,
    }));
  },

  async approveDecryption() {
    const sb = client();
    const election = await this.getElection();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('Trustee login required');
    const { error } = await sb.from('trustee_approvals').insert({
      election_id: election.id,
      trustee_user_id: user.id,
    });
    if (error) throw new Error(error.message);
  },
};
