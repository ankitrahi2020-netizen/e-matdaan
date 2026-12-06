import { localVotingService } from './localService';
import { isSupabaseConfigured, supabase, supabaseVotingService } from './supabaseService';
import type { VotingService } from './votingService';

export const votingService: VotingService = isSupabaseConfigured
  ? supabaseVotingService
  : localVotingService;

export { isSupabaseConfigured, supabase };
