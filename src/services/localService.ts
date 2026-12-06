import {
  computeBlockHash,
  decryptBallotWithPrivateKey,
  encryptBallotWithPublicKey,
  generateElectionRsaKeyPair,
  maskVoterCode,
  sha256Hex,
} from '../utils/crypto';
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
  Voter,
} from '../types/voting';
import type { OtpChallengeResponse, RegisterVoterInput, VotingService } from './votingService';

const STORAGE_KEY = 'ematdaan_local_db_v1';
const VOTER_SESSION_KEY = 'ematdaan_voter_session_v1';
const ADMIN_SESSION_KEY = 'ematdaan_admin_session_v1';

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara', 'Pari', 'Myra', 'Riya', 'Kavya', 'Navya',
  'Rohan', 'Karan', 'Siddharth', 'Vikram', 'Nikhil', 'Pooja', 'Sneha', 'Meera', 'Divya', 'Neha',
];
const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Nair', 'Gupta', 'Singh', 'Mehta', 'Desai', 'Joshi', 'Kulkarni',
  'Reddy', 'Iyer', 'Choudhary', 'Mishra', 'Tiwari', 'Yadav', 'Bose', 'Das', 'Banerjee', 'Rao',
];

interface LocalDb {
  initialized: boolean;
  election: Election;
  // Demo only: in production, the private decryption key would be split among independent trustees using threshold cryptography (e.g. Shamir/ElGamal), never stored in the browser.
  privateKeyPkcs8: string;
  electionSalt: string;
  candidates: Candidate[];
  voters: Voter[];
  blocks: BallotBlock[];
  tamperBackups: Record<string, string>;
  securityEvents: SecurityEvent[];
  auditLogs: AuditLogEntry[];
  serverNodes: ServerNode[];
  trusteeApprovals: TrusteeApproval[];
  otpChallenges: Record<string, { code: string; expiresAt: number; attempts: number; lockedUntil: number | null }>;
  voteTimestampsByPseudonym: Record<string, number[]>;
}

function readDb(): LocalDb | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalDb) : null;
  } catch {
    return null;
  }
}

function writeDb(db: LocalDb): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

let initPromise: Promise<void> | null = null;

async function buildInitialDb(): Promise<LocalDb> {
  const { publicKeySpkiBase64, privateKeyPkcs8Base64 } = await generateElectionRsaKeyPair();
  const electionId = 'elec-student-council-2026';
  const electionSalt = 'ematdaan-salt-' + Math.random().toString(36).slice(2, 12);
  const now = Date.now();

  const election: Election = {
    id: electionId,
    title: 'Student Council Election 2026',
    post: 'President',
    status: 'open',
    startsAt: new Date(now).toISOString(),
    endsAt: new Date(now + 7 * 24 * 3600 * 1000).toISOString(),
    allowRevote: true,
    liveResults: true,
    publicKey: publicKeySpkiBase64,
    createdAt: new Date(now).toISOString(),
  };

  const candidates: Candidate[] = [
    {
      id: 'cand-1',
      electionId,
      name: 'Aarav Kulkarni',
      party: 'Campus Progress Alliance',
      symbolEmoji: '🌱',
      manifesto: '24x7 library access, high-speed campus Wi-Fi, and transparent club funding.',
      avatarColor: '#0B1F3A',
      isNota: false,
      sortOrder: 1,
    },
    {
      id: 'cand-2',
      electionId,
      name: 'Meera Krishnan',
      party: 'Student Innovation Front',
      symbolEmoji: '💡',
      manifesto: 'Peer mentorship labs, hackathon micro-grants, and mental wellness cells.',
      avatarColor: '#1D4ED8',
      isNota: false,
      sortOrder: 2,
    },
    {
      id: 'cand-3',
      electionId,
      name: 'Kabir Deshmukh',
      party: 'United Scholars Forum',
      symbolEmoji: '📘',
      manifesto: 'Subsidized hostel dining, accessible ramps across blocks, and placement prep.',
      avatarColor: '#0F766E',
      isNota: false,
      sortOrder: 3,
    },
    {
      id: 'cand-4',
      electionId,
      name: 'Zoya Siddiqui',
      party: 'Green & Inclusive Collective',
      symbolEmoji: '🕊️',
      manifesto: 'Zero-waste campus, solar shuttles, and safer late-evening transit.',
      avatarColor: '#7C3AED',
      isNota: false,
      sortOrder: 4,
    },
    {
      id: 'cand-nota',
      electionId,
      name: 'None of the Above (NOTA)',
      party: 'Independent Choice',
      symbolEmoji: '🚫',
      manifesto: 'Record an active vote rejecting all listed candidates.',
      avatarColor: '#475569',
      isNota: true,
      sortOrder: 5,
    },
  ];

  // Seed 60 fictional voters EMD1000001..EMD1000060
  const voters: Voter[] = [];
  for (let i = 1; i <= 60; i++) {
    const numStr = String(i).padStart(4, '0');
    const voterCode = `EMD100${numStr}`;
    const last4 = voterCode.slice(-4);
    const aadhaarLast4Hash = await sha256Hex(`${last4}${voterCode}`);
    const fullName = `${FIRST_NAMES[(i - 1) % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;
    const isPreVoted = i <= 30;
    const isPreRegisteredDemo = i >= 31 && i <= 35;

    voters.push({
      id: `voter-${i}`,
      electionId,
      voterCode,
      fullName,
      aadhaarLast4Hash,
      registeredAt: isPreVoted || isPreRegisteredDemo ? new Date(now - 86400 * 1000).toISOString() : null,
      biometricEnrolled: isPreVoted || isPreRegisteredDemo,
      hasVoted: false,
      otpVerifiedAt: null,
      email: isPreRegisteredDemo ? `voter${i - 30}@ematdaan.demo` : undefined,
    });
  }

  // Genesis block
  const genesisTs = now - 3600 * 1000 * 6;
  const genesisPrev = '0'.repeat(64);
  const genesisHash = await computeBlockHash(0, genesisTs, 'GENESIS', 'GENESIS', genesisPrev);
  const blocks: BallotBlock[] = [
    {
      id: 'blk-0',
      electionId,
      idx: 0,
      tsMs: genesisTs,
      pseudonym: 'GENESIS',
      ciphertext: 'GENESIS',
      prevHash: genesisPrev,
      hash: genesisHash,
      status: 'active',
    },
  ];

  // Deterministic weighted distribution across 30 pre-cast votes so charts look realistic
  const weights = [0, 0, 0, 1, 1, 1, 2, 2, 3, 4];
  for (let i = 0; i < 30; i++) {
    const voter = voters[i];
    const picked = candidates[weights[i % weights.length]];
    const ciphertext = await encryptBallotWithPublicKey(publicKeySpkiBase64, picked.id);
    const pseudonym = await sha256Hex(`${voter.voterCode}${electionSalt}`);
    const prevBlock = blocks[blocks.length - 1];
    const idx = prevBlock.idx + 1;
    const tsMs = genesisTs + (i + 1) * 5 * 60 * 1000;
    const hash = await computeBlockHash(idx, tsMs, pseudonym, ciphertext, prevBlock.hash);

    blocks.push({
      id: `blk-${idx}`,
      electionId,
      idx,
      tsMs,
      pseudonym,
      ciphertext,
      prevHash: prevBlock.hash,
      hash,
      status: 'active',
    });
    voter.hasVoted = true;
  }

  const db: LocalDb = {
    initialized: true,
    election,
    privateKeyPkcs8: privateKeyPkcs8Base64,
    electionSalt,
    candidates,
    voters,
    blocks,
    tamperBackups: {},
    securityEvents: [
      {
        id: 'sec-seed-1',
        electionId,
        type: 'system_boot',
        severity: 'low',
        message: 'Election ledger initialized with RSA-OAEP 2048 key pair and 30 sealed ballots.',
        simulated: false,
        createdAt: new Date(now - 3600 * 1000).toISOString(),
      },
    ],
    auditLogs: [
      {
        id: 'aud-seed-1',
        electionId,
        actorId: 'system',
        actorRole: 'system',
        eventType: 'election_opened',
        details: { title: election.title, post: election.post },
        createdAt: new Date(now - 2 * 3600 * 1000).toISOString(),
      },
    ],
    serverNodes: [
      { id: 'node-1', name: 'Node 1 — Mumbai Primary', region: 'ap-south-1a', status: 'up', loadPercent: 34 },
      { id: 'node-2', name: 'Node 2 — Delhi Failover', region: 'ap-south-1b', status: 'up', loadPercent: 28 },
      { id: 'node-3', name: 'Node 3 — Bengaluru Edge', region: 'ap-south-1c', status: 'up', loadPercent: 21 },
    ],
    trusteeApprovals: [
      { id: 'tr-1', electionId, trusteeIndex: 1, trusteeName: 'Dr. Kavita Rao (Faculty Observer)', trusteeEmail: 'trustee1@ematdaan.demo', approved: false, approvedAt: null },
      { id: 'tr-2', electionId, trusteeIndex: 2, trusteeName: 'Prof. Rajesh Menon (Dean Nominee)', trusteeEmail: 'trustee2@ematdaan.demo', approved: false, approvedAt: null },
      { id: 'tr-3', electionId, trusteeIndex: 3, trusteeName: 'Sanya Kapoor (Student Ombudsperson)', trusteeEmail: 'trustee3@ematdaan.demo', approved: false, approvedAt: null },
    ],
    otpChallenges: {},
    voteTimestampsByPseudonym: {},
  };

  writeDb(db);
  return db;
}

async function getDb(): Promise<LocalDb> {
  const existing = readDb();
  if (existing && existing.initialized) return existing;
  if (!initPromise) {
    initPromise = buildInitialDb().then(() => {
      initPromise = null;
    });
  }
  await initPromise;
  return readDb()!;
}

function appendAudit(db: LocalDb, actorId: string, actorRole: string, eventType: string, details: Record<string, unknown> = {}) {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    electionId: db.election.id,
    actorId,
    actorRole,
    eventType,
    details,
    createdAt: new Date().toISOString(),
  });
}

function appendSecurityEvent(db: LocalDb, type: string, severity: 'low' | 'medium' | 'high', message: string, simulated = false) {
  db.securityEvents.unshift({
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    electionId: db.election.id,
    type,
    severity,
    message,
    simulated,
    createdAt: new Date().toISOString(),
  });
}

async function appendBallotInternal(db: LocalDb, voter: Voter, candidateId: string): Promise<BallotBlock> {
  if (db.election.status !== 'open' || Date.now() > new Date(db.election.endsAt).getTime()) {
    appendSecurityEvent(db, 'post_close_attempt', 'high', `Ballot attempt rejected after election closed (voter ${maskVoterCode(voter.voterCode)}).`);
    writeDb(db);
    throw new Error('Election is closed. Voting is no longer permitted.');
  }

  const pseudonym = await sha256Hex(`${voter.voterCode}${db.electionSalt}`);
  const activeExisting = db.blocks.find((b) => b.pseudonym === pseudonym && b.status === 'active');
  if (!db.election.allowRevote && activeExisting) {
    throw new Error('Re-voting is disabled for this election.');
  }

  // Vote burst detection (>3 casts in 60s)
  const now = Date.now();
  const recent = (db.voteTimestampsByPseudonym[pseudonym] ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  db.voteTimestampsByPseudonym[pseudonym] = recent;
  if (recent.length > 3) {
    appendSecurityEvent(db, 'vote_burst', 'medium', 'Rapid re-vote burst (>3 casts in 60s) detected for a single pseudonym.');
  }

  const ciphertext = await encryptBallotWithPublicKey(db.election.publicKey, candidateId);
  const lastBlock = db.blocks[db.blocks.length - 1];
  const idx = lastBlock.idx + 1;
  const hash = await computeBlockHash(idx, now, pseudonym, ciphertext, lastBlock.hash);

  for (const b of db.blocks) {
    if (b.pseudonym === pseudonym && b.status === 'active') {
      b.status = 'superseded';
    }
  }

  const newBlock: BallotBlock = {
    id: `blk-${idx}`,
    electionId: db.election.id,
    idx,
    tsMs: now,
    pseudonym,
    ciphertext,
    prevHash: lastBlock.hash,
    hash,
    status: 'active',
  };

  db.blocks.push(newBlock);
  voter.hasVoted = true;
  writeDb(db);
  return newBlock;
}

export const localVotingService: VotingService = {
  mode: 'local',

  async ensureInitialized() {
    await getDb();
  },

  async initializeDemoData() {
    const db = await buildInitialDb();
    return { electionId: db.election.id, seededVoters: db.voters.length, seededVotes: 30 };
  },

  async resetDemoData() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(VOTER_SESSION_KEY);
    localStorage.removeItem(ADMIN_SESSION_KEY);
    await buildInitialDb();
  },

  async getElection() {
    const db = await getDb();
    return db.election;
  },

  async getCandidates(electionId) {
    const db = await getDb();
    return db.candidates.filter((c) => c.electionId === electionId).sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getStats() {
    const db = await getDb();
    const activeVotes = db.blocks.filter((b) => b.idx > 0 && b.status === 'active').length;
    return {
      totalRegistered: db.voters.filter((v) => v.registeredAt !== null).length,
      totalVotesCast: activeVotes,
      endsAt: db.election.endsAt,
      status: db.election.status,
    };
  },

  async getDemoVoterHints(): Promise<DemoVoterHint[]> {
    const db = await getDb();
    // Return 5 unregistered voters (EMD1000036..EMD1000040) for /register & 5 registered unvoted (EMD1000031..35)
    return db.voters
      .filter((v) => !v.hasVoted)
      .slice(0, 10)
      .map((v) => ({
        voterCode: v.voterCode,
        fullName: v.fullName,
        aadhaarLast4: v.voterCode.slice(-4),
        email: v.email ?? `${v.voterCode.toLowerCase()}@ematdaan.demo`,
        password: 'Voter@123',
      }));
  },

  async checkElectoralRoll(voterCode, aadhaarLast4) {
    const db = await getDb();
    const code = voterCode.trim().toUpperCase();
    const voter = db.voters.find((v) => v.voterCode === code);
    const hash = await sha256Hex(`${aadhaarLast4.trim()}${code}`);
    if (!voter || voter.aadhaarLast4Hash !== hash) {
      throw new Error('Not found in electoral roll');
    }
    return {
      fullName: voter.fullName,
      voterCode: voter.voterCode,
      alreadyRegistered: voter.registeredAt !== null,
    };
  },

  async completeRegistration(input: RegisterVoterInput) {
    const db = await getDb();
    const code = input.voterCode.trim().toUpperCase();
    const voter = db.voters.find((v) => v.voterCode === code);
    const hash = await sha256Hex(`${input.aadhaarLast4.trim()}${code}`);
    if (!voter || voter.aadhaarLast4Hash !== hash) {
      throw new Error('Not found in electoral roll');
    }
    voter.registeredAt = new Date().toISOString();
    voter.biometricEnrolled = true;
    if (input.email) voter.email = input.email;
    appendAudit(db, voter.id, 'voter', 'voter_registered', { maskedCode: maskVoterCode(code) });
    writeDb(db);
    return { voterCode: voter.voterCode, fullName: voter.fullName };
  },

  async requestOtp(voterCode): Promise<OtpChallengeResponse> {
    const db = await getDb();
    const code = voterCode.trim().toUpperCase();
    const voter = db.voters.find((v) => v.voterCode === code);
    if (!voter || !voter.registeredAt) {
      throw new Error('Voter ID is not registered yet. Please complete registration first.');
    }

    const existing = db.otpChallenges[code];
    if (existing?.lockedUntil && existing.lockedUntil > Date.now()) {
      const wait = Math.ceil((existing.lockedUntil - Date.now()) / 1000);
      throw new Error(`Account locked for ${wait}s after 3 wrong OTP attempts.`);
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    db.otpChallenges[code] = {
      code: otp,
      expiresAt: Date.now() + 5 * 60 * 1000,
      attempts: 0,
      lockedUntil: null,
    };
    writeDb(db);
    return { expiresInSeconds: 300, demoCode: otp };
  },

  async verifyOtp(voterCode, inputCode) {
    const db = await getDb();
    const code = voterCode.trim().toUpperCase();
    const voter = db.voters.find((v) => v.voterCode === code);
    if (!voter) throw new Error('Voter not found.');

    const challenge = db.otpChallenges[code];
    if (!challenge) throw new Error('No active OTP challenge. Please request a new OTP.');

    if (challenge.lockedUntil && challenge.lockedUntil > Date.now()) {
      const wait = Math.ceil((challenge.lockedUntil - Date.now()) / 1000);
      throw new Error(`Locked due to repeated wrong OTPs. Wait ${wait}s.`);
    }

    if (challenge.expiresAt < Date.now()) {
      throw new Error('OTP expired. Request a new code.');
    }

    if (challenge.code !== inputCode.trim()) {
      challenge.attempts += 1;
      if (challenge.attempts >= 3) {
        challenge.lockedUntil = Date.now() + 30_000;
        appendSecurityEvent(
          db,
          'otp_fail',
          'high',
          `3 consecutive wrong OTP attempts on ${maskVoterCode(code)} — locked for 30s.`
        );
        writeDb(db);
        throw new Error('3 wrong OTP attempts. Locked for 30 seconds.');
      }
      appendSecurityEvent(
        db,
        'otp_fail',
        challenge.attempts === 2 ? 'medium' : 'low',
        `Wrong OTP attempt #${challenge.attempts} on ${maskVoterCode(code)}.`
      );
      writeDb(db);
      throw new Error(`Incorrect OTP. ${3 - challenge.attempts} attempt(s) remaining.`);
    }

    const nowIso = new Date().toISOString();
    voter.otpVerifiedAt = nowIso;
    writeDb(db);

    const session: SessionVoter = {
      voterId: voter.id,
      voterCode: voter.voterCode,
      fullName: voter.fullName,
      otpVerifiedAt: nowIso,
      faceVerified: true,
      hasVoted: voter.hasVoted,
    };
    localStorage.setItem(VOTER_SESSION_KEY, JSON.stringify(session));
    return { verifiedAt: nowIso, voter: session };
  },

  async getCurrentVoterSession() {
    try {
      const raw = localStorage.getItem(VOTER_SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as SessionVoter;
      const db = await getDb();
      const voter = db.voters.find((v) => v.id === session.voterId);
      if (!voter) return null;
      return { ...session, hasVoted: voter.hasVoted };
    } catch {
      return null;
    }
  },

  async logoutVoter() {
    localStorage.removeItem(VOTER_SESSION_KEY);
  },

  async castBallot(candidateId, channel = 'web'): Promise<Receipt> {
    const db = await getDb();
    const session = await this.getCurrentVoterSession();
    if (!session) throw new Error('You must log in before casting a ballot.');
    const voter = db.voters.find((v) => v.id === session.voterId);
    if (!voter) throw new Error('Voter record not found.');

    const block = await appendBallotInternal(db, voter, candidateId);
    return {
      idx: block.idx,
      hash: block.hash,
      prevHash: block.prevHash,
      tsMs: block.tsMs,
      status: block.status,
      electionTitle: db.election.title,
      post: db.election.post,
      channel,
    };
  },

  async castSmsOrAssistedBallot(voterCode, candidateId, channel): Promise<Receipt> {
    const db = await getDb();
    const code = voterCode.trim().toUpperCase();
    const voter = db.voters.find((v) => v.voterCode === code);
    if (!voter) throw new Error('Voter ID not found in electoral roll.');
    if (!voter.registeredAt) {
      voter.registeredAt = new Date().toISOString();
      voter.biometricEnrolled = true;
    }
    const block = await appendBallotInternal(db, voter, candidateId);
    appendAudit(db, voter.id, 'voter', `ballot_${channel}`, { idx: block.idx });
    writeDb(db);
    return {
      idx: block.idx,
      hash: block.hash,
      prevHash: block.prevHash,
      tsMs: block.tsMs,
      status: block.status,
      electionTitle: db.election.title,
      post: db.election.post,
      channel,
    };
  },

  async getTally(electionId): Promise<TallyResponse> {
    const db = await getDb();
    const approvals = db.trusteeApprovals.filter((t) => t.approved).length;
    const canShow = db.election.liveResults || (db.election.status === 'closed' && approvals >= 2);
    const totalRegistered = db.voters.length;

    if (!canShow) {
      return {
        state: db.election.status === 'closed' ? 'awaiting_certification' : 'awaiting_certification',
        electionStatus: db.election.status,
        approvals,
        requiredApprovals: 2,
        totalRegistered,
        totalVotesCast: 0,
        turnoutPercent: 0,
        notaVotes: 0,
        spoiledVotes: 0,
        candidates: [],
        computedAt: new Date().toISOString(),
      };
    }

    const candidates = db.candidates.filter((c) => c.electionId === electionId).sort((a, b) => a.sortOrder - b.sortOrder);
    const counts: Record<string, number> = {};
    for (const c of candidates) counts[c.id] = 0;

    let spoiledVotes = 0;
    const activeBlocks = db.blocks.filter((b) => b.idx > 0 && b.status === 'active');

    for (const block of activeBlocks) {
      try {
        const parsed = await decryptBallotWithPrivateKey(db.privateKeyPkcs8, block.ciphertext);
        if (parsed?.candidateId && counts[parsed.candidateId] !== undefined) {
          counts[parsed.candidateId] += 1;
        } else {
          spoiledVotes += 1;
        }
      } catch {
        spoiledVotes += 1;
      }
    }

    const notaCand = candidates.find((c) => c.isNota);
    const totalVotesCast = activeBlocks.length;

    return {
      state: 'ready',
      electionStatus: db.election.status,
      approvals,
      requiredApprovals: 2,
      totalRegistered,
      totalVotesCast,
      turnoutPercent: totalRegistered > 0 ? Math.round((totalVotesCast / totalRegistered) * 1000) / 10 : 0,
      notaVotes: notaCand ? counts[notaCand.id] ?? 0 : 0,
      spoiledVotes,
      candidates: candidates.map((c) => ({
        candidateId: c.id,
        name: c.name,
        party: c.party,
        symbolEmoji: c.symbolEmoji,
        isNota: c.isNota,
        votes: counts[c.id] ?? 0,
        avatarColor: c.avatarColor,
      })),
      computedAt: new Date().toISOString(),
    };
  },

  async getLedgerBlocks() {
    const db = await getDb();
    return [...db.blocks].sort((a, b) => a.idx - b.idx);
  },

  async findBlockByReceipt(receiptHash) {
    const db = await getDb();
    const target = receiptHash.trim().toLowerCase();
    return db.blocks.find((b) => b.hash.toLowerCase() === target) ?? null;
  },

  async loginAdmin(email, password) {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail === 'admin@ematdaan.demo' && password === 'Admin@123') {
      const session = { email: cleanEmail, role: 'admin' as const };
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
      return session;
    }
    if (['trustee1@ematdaan.demo', 'trustee2@ematdaan.demo', 'trustee3@ematdaan.demo'].includes(cleanEmail) && password === 'Trustee@123') {
      const session = { email: cleanEmail, role: 'trustee' as const };
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
      return session;
    }
    throw new Error('Invalid credentials. Demo admin: admin@ematdaan.demo / Admin@123');
  },

  async logoutAdmin() {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  },

  async getAdminSession() {
    try {
      const raw = localStorage.getItem(ADMIN_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async updateElection(patch) {
    const db = await getDb();
    const prevStatus = db.election.status;
    const nextPatch = { ...patch };
    if (nextPatch.status === 'open') {
      const currentEnds = new Date(nextPatch.endsAt ?? db.election.endsAt).getTime();
      if (currentEnds <= Date.now()) {
        const now = Date.now();
        nextPatch.endsAt = new Date(now + 7 * 24 * 3600 * 1000).toISOString();
        if (new Date(db.election.startsAt).getTime() > now) {
          nextPatch.startsAt = new Date(now).toISOString();
        }
      }
    }
    db.election = { ...db.election, ...nextPatch };
    if (nextPatch.status && nextPatch.status !== prevStatus) {
      appendAudit(db, 'admin', 'admin', `election_${nextPatch.status}`, { from: prevStatus, to: nextPatch.status, endsAt: db.election.endsAt });
    } else {
      appendAudit(db, 'admin', 'admin', 'election_updated', nextPatch as Record<string, unknown>);
    }
    writeDb(db);
    return db.election;
  },

  async upsertCandidate(candidate) {
    const db = await getDb();
    if (candidate.id) {
      const idx = db.candidates.findIndex((c) => c.id === candidate.id);
      if (idx !== -1) {
        db.candidates[idx] = { ...db.candidates[idx], ...candidate, id: candidate.id };
        appendAudit(db, 'admin', 'admin', 'candidate_updated', { name: candidate.name });
        writeDb(db);
        return db.candidates[idx];
      }
    }
    const created: Candidate = {
      ...candidate,
      id: `cand-${Date.now()}`,
      electionId: db.election.id,
    };
    db.candidates.push(created);
    appendAudit(db, 'admin', 'admin', 'candidate_added', { name: created.name });
    writeDb(db);
    return created;
  },

  async deleteCandidate(candidateId) {
    const db = await getDb();
    const target = db.candidates.find((c) => c.id === candidateId);
    db.candidates = db.candidates.filter((c) => c.id !== candidateId);
    if (target) appendAudit(db, 'admin', 'admin', 'candidate_deleted', { name: target.name });
    writeDb(db);
  },

  async uploadCandidatePhoto(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read photo file'));
      reader.readAsDataURL(file);
    });
  },

  async getMaskedVoterRoll(): Promise<MaskedVoterRow[]> {
    const db = await getDb();
    return db.voters.map((v) => ({
      id: v.id,
      maskedVoterCode: maskVoterCode(v.voterCode),
      fullName: v.fullName,
      registered: v.registeredAt !== null,
      hasVoted: v.hasVoted,
    }));
  },

  async getSecurityEvents() {
    const db = await getDb();
    return db.securityEvents;
  },

  async getAuditLogs() {
    const db = await getDb();
    return db.auditLogs;
  },

  async getServerNodes() {
    const db = await getDb();
    return db.serverNodes;
  },

  async simulateAttack(type) {
    const db = await getDb();
    if (type === 'ddos') {
      db.serverNodes = db.serverNodes.map((n) =>
        n.id === 'node-1' ? { ...n, status: 'down', loadPercent: 0 } : { ...n, status: 'up', loadPercent: Math.min(n.loadPercent + 28, 86) }
      );
      appendSecurityEvent(
        db,
        'ddos_spike',
        'high',
        'Simulated DDoS spike: Node 1 taken offline; automatic failover routed traffic to Node 2 & Node 3.',
        true
      );
    } else if (type === 'otp_bruteforce') {
      appendSecurityEvent(
        db,
        'otp_bruteforce_sim',
        'high',
        'Simulated OTP brute-force burst (24 attempts/min from single subnet); rate limiter engaged.',
        true
      );
    } else if (type === 'tamper') {
      appendSecurityEvent(
        db,
        'ballot_tamper_sim',
        'high',
        'Simulated tampering alert: audit monitor flagged anomalous ciphertext check.',
        true
      );
    } else if (type === 'restore') {
      db.serverNodes = db.serverNodes.map((n, i) => ({
        ...n,
        status: 'up',
        loadPercent: [34, 28, 21][i] ?? 25,
      }));
      appendSecurityEvent(db, 'nodes_restored', 'low', 'All 3 redundant server nodes restored to healthy status.', true);
    }
    appendAudit(db, 'admin', 'admin', `simulate_${type}`, { simulated: true });
    writeDb(db);
  },

  async tamperBlock(idx) {
    const db = await getDb();
    const block = db.blocks.find((b) => b.idx === idx);
    if (!block) throw new Error(`Block #${idx} not found`);
    if (idx <= 0) throw new Error('Cannot tamper genesis block #0; choose block #1 or later');
    if (!db.tamperBackups[block.id]) {
      db.tamperBackups[block.id] = block.ciphertext;
    }
    block.ciphertext = `TAMPERED_CIPHERTEXT_${Math.random().toString(36).slice(2, 14).toUpperCase()}`;
    appendSecurityEvent(db, 'ledger_tamper_test', 'high', `Demo tamper test applied on block #${idx} without recomputing SHA-256 hash.`, true);
    appendAudit(db, 'admin', 'admin', 'demo_tamper_block', { idx });
    writeDb(db);
  },

  async restoreLedger() {
    const db = await getDb();
    for (const [blockId, origCiphertext] of Object.entries(db.tamperBackups)) {
      const blk = db.blocks.find((b) => b.id === blockId);
      if (blk) blk.ciphertext = origCiphertext;
    }
    db.tamperBackups = {};
    appendAudit(db, 'admin', 'admin', 'demo_restore_ledger', { restored: true });
    writeDb(db);
  },

  async getTrusteeApprovals() {
    const db = await getDb();
    return db.trusteeApprovals;
  },

  async approveDecryption(trusteeIndex) {
    const db = await getDb();
    const tr = db.trusteeApprovals.find((t) => t.trusteeIndex === trusteeIndex);
    if (!tr) throw new Error('Trustee not found');
    tr.approved = true;
    tr.approvedAt = new Date().toISOString();
    appendAudit(db, tr.trusteeEmail, 'trustee', 'trustee_approved_decryption', { trusteeName: tr.trusteeName });
    writeDb(db);
  },
};
