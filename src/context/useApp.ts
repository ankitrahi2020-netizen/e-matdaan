import { createContext, useContext } from 'react';
import type { Election, Language, Receipt, SessionVoter } from '../types/voting';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'info' | 'success' | 'warning' | 'error';
}

export interface AppContextValue {
  ready: boolean;
  initError: string | null;
  election: Election | null;
  refreshElection: () => Promise<void>;
  voterSession: SessionVoter | null;
  refreshVoterSession: () => Promise<void>;
  selectedCandidateId: string | null;
  setSelectedCandidateId: (id: string | null) => void;
  lastReceipt: Receipt | null;
  setLastReceipt: (r: Receipt | null) => void;
  adminSession: { email: string; role: 'admin' | 'trustee' } | null;
  refreshAdminSession: () => Promise<void>;
  language: Language;
  setLanguage: (lang: Language) => void;
  textSize: 'sm' | 'base' | 'lg';
  setTextSize: (s: 'sm' | 'base' | 'lg') => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  toasts: ToastItem[];
  addToast: (title: string, description?: string, variant?: ToastItem['variant']) => void;
  dismissToast: (id: string) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
