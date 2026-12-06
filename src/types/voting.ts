export type ElectionStatus = 'draft' | 'open' | 'closed';
export type BlockStatus = 'active' | 'superseded';
export type AppRole = 'admin' | 'trustee' | 'voter';
export type Language = 'en' | 'hi';

export interface Candidate {
  id: string;
  electionId: string;
  name: string;
  party: string;
  symbolEmoji: string;
  manifesto: string;
  photoUrl?: string | null;
  avatarColor: string;
  isNota: boolean;
  sortOrder: number;
}

export interface Election {
  id: string;
  title: string;
  post: string;
  status: ElectionStatus;
  startsAt: string;
  endsAt: string;
  allowRevote: boolean;
  liveResults: boolean;
  publicKey: string; // SPKI base64 RSA-OAEP 2048
  createdAt: string;
}

export interface Voter {
  id: string;
  electionId: string;
  voterCode: string; // EMD1000001..EMD1000060
  fullName: string;
  aadhaarLast4Hash: string;
  registeredAt: string | null;
  biometricEnrolled: boolean;
  hasVoted: boolean;
  otpVerifiedAt: string | null;
  email?: string;
}

export interface MaskedVoterRow {
  id: string;
  maskedVoterCode: string;
  fullName: string;
  registered: boolean;
  hasVoted: boolean;
}

export interface BallotBlock {
  id: string;
  electionId: string;
  idx: number;
  tsMs: number;
  pseudonym: string;
  ciphertext: string;
  prevHash: string;
  hash: string;
  status: BlockStatus;
}

export interface ChainVerificationResult {
  valid: boolean;
  totalBlocks: number;
  brokenAtIdx: number | null;
  reason?: string;
  checkedIndices: number[];
}

export interface SecurityEvent {
  id: string;
  electionId: string;
  type: string;
  severity: 'low' | 'medium' | 'high';
  message: string;
  simulated: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  electionId: string;
  actorId: string;
  actorRole: string;
  eventType: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ServerNode {
  id: string;
  name: string;
  region: string;
  status: 'up' | 'down';
  loadPercent: number;
}

export interface TrusteeApproval {
  id: string;
  electionId: string;
  trusteeIndex: number;
  trusteeName: string;
  trusteeEmail: string;
  approved: boolean;
  approvedAt: string | null;
}

export interface CandidateTally {
  candidateId: string;
  name: string;
  party: string;
  symbolEmoji: string;
  isNota: boolean;
  votes: number;
  avatarColor: string;
}

export interface TallyResponse {
  state: 'ready' | 'awaiting_certification' | 'hidden';
  electionStatus: ElectionStatus;
  approvals: number;
  requiredApprovals: number;
  totalRegistered: number;
  totalVotesCast: number; // active ballots excluding genesis
  turnoutPercent: number;
  notaVotes: number;
  spoiledVotes: number;
  candidates: CandidateTally[];
  computedAt: string;
}

export interface Receipt {
  idx: number;
  hash: string;
  prevHash: string;
  tsMs: number;
  status: BlockStatus;
  electionTitle: string;
  post: string;
  channel?: 'web' | 'sms' | 'assisted';
}

export interface DemoVoterHint {
  voterCode: string;
  fullName: string;
  aadhaarLast4: string;
  email: string;
  password: string;
}

export interface SessionVoter {
  voterId: string;
  voterCode: string;
  fullName: string;
  otpVerifiedAt: string;
  faceVerified: boolean;
  hasVoted: boolean;
}
