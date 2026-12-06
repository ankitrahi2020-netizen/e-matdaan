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

export interface RegisterVoterInput {
  voterCode: string;
  aadhaarLast4: string;
  email?: string;
  password?: string;
}

export interface OtpChallengeResponse {
  expiresInSeconds: number;
  demoCode?: string;
}

export interface VotingService {
  readonly mode: 'local' | 'supabase';

  // Initialization & Stats
  ensureInitialized(): Promise<void>;
  initializeDemoData(): Promise<{ electionId: string; seededVoters: number; seededVotes: number }>;
  resetDemoData(): Promise<void>;
  getElection(): Promise<Election>;
  getCandidates(electionId: string): Promise<Candidate[]>;
  getStats(): Promise<{ totalRegistered: number; totalVotesCast: number; endsAt: string; status: Election['status'] }>;
  getDemoVoterHints(): Promise<DemoVoterHint[]>;

  // Voter Registration & 3FA Login
  checkElectoralRoll(voterCode: string, aadhaarLast4: string): Promise<{ fullName: string; voterCode: string; alreadyRegistered: boolean }>;
  completeRegistration(input: RegisterVoterInput): Promise<{ voterCode: string; fullName: string }>;
  requestOtp(voterCode: string, credentials?: { email: string; password: string }): Promise<OtpChallengeResponse>;
  verifyOtp(voterCode: string, code: string): Promise<{ verifiedAt: string; voter: SessionVoter }>;
  getCurrentVoterSession(): Promise<SessionVoter | null>;
  logoutVoter(): Promise<void>;

  // Voting & Fallback Channels
  castBallot(candidateId: string, channel?: 'web' | 'sms' | 'assisted'): Promise<Receipt>;
  castSmsOrAssistedBallot(voterCode: string, candidateId: string, channel: 'sms' | 'assisted'): Promise<Receipt>;

  // Results & Public Audit
  getTally(electionId: string): Promise<TallyResponse>;
  getLedgerBlocks(electionId: string): Promise<BallotBlock[]>;
  findBlockByReceipt(receiptHash: string): Promise<BallotBlock | null>;

  // Admin & Trustee Auth
  loginAdmin(email: string, password: string): Promise<{ email: string; role: 'admin' | 'trustee' }>;
  logoutAdmin(): Promise<void>;
  getAdminSession(): Promise<{ email: string; role: 'admin' | 'trustee' } | null>;

  // Admin Operations
  updateElection(patch: Partial<Pick<Election, 'title' | 'post' | 'startsAt' | 'endsAt' | 'allowRevote' | 'liveResults' | 'status'>>): Promise<Election>;
  upsertCandidate(candidate: Omit<Candidate, 'id' | 'electionId'> & { id?: string }): Promise<Candidate>;
  deleteCandidate(candidateId: string): Promise<void>;
  uploadCandidatePhoto(file: File): Promise<string>;
  getMaskedVoterRoll(electionId: string): Promise<MaskedVoterRow[]>;
  getSecurityEvents(electionId: string): Promise<SecurityEvent[]>;
  getAuditLogs(electionId: string): Promise<AuditLogEntry[]>;
  getServerNodes(): Promise<ServerNode[]>;
  simulateAttack(type: 'ddos' | 'otp_bruteforce' | 'tamper' | 'restore'): Promise<void>;
  tamperBlock(idx: number): Promise<void>;
  restoreLedger(): Promise<void>;
  getTrusteeApprovals(electionId: string): Promise<TrusteeApproval[]>;
  approveDecryption(trusteeIndex: number): Promise<void>;
}
