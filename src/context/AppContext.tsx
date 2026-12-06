import React, { useCallback, useEffect, useState } from 'react';
import { votingService } from '../services';
import type { Election, Language, Receipt, SessionVoter } from '../types/voting';
import { AppContext, type ToastItem } from './useApp';

export type { ToastItem };

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [election, setElection] = useState<Election | null>(null);
  const [voterSession, setVoterSession] = useState<SessionVoter | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(() => {
    try {
      const raw = sessionStorage.getItem('ematdaan_last_receipt');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [adminSession, setAdminSession] = useState<{ email: string; role: 'admin' | 'trustee' } | null>(null);
  const [language, setLanguageState] = useState<Language>(() => (localStorage.getItem('ematdaan_lang') as Language) || 'en');
  const [textSize, setTextSizeState] = useState<'sm' | 'base' | 'lg'>(() => (localStorage.getItem('ematdaan_textsize') as 'sm' | 'base' | 'lg') || 'base');
  const [highContrast, setHighContrastState] = useState<boolean>(() => localStorage.getItem('ematdaan_hc') === '1');
  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => localStorage.getItem('ematdaan_rm') === '1');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (title: string, description?: string, variant: ToastItem['variant'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, description, variant }]);
      setTimeout(() => dismissToast(id), 7500);
    },
    [dismissToast]
  );

  const refreshElection = useCallback(async () => {
    try {
      const elec = await votingService.getElection();
      setElection(elec);
      setInitError(null);
    } catch (err) {
      setInitError((err as Error).message);
    }
  }, []);

  const refreshVoterSession = useCallback(async () => {
    const s = await votingService.getCurrentVoterSession();
    setVoterSession(s);
  }, []);

  const refreshAdminSession = useCallback(async () => {
    const s = await votingService.getAdminSession();
    setAdminSession(s);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await votingService.ensureInitialized();
        await Promise.all([refreshElection(), refreshVoterSession(), refreshAdminSession()]);
      } catch (err) {
        if (active) setInitError((err as Error).message);
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshElection, refreshVoterSession, refreshAdminSession]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('text-size-sm', 'text-size-base', 'text-size-lg');
    root.classList.add(`text-size-${textSize}`);
    root.classList.toggle('high-contrast', highContrast);
    root.classList.toggle('reduce-motion', reduceMotion);
  }, [textSize, highContrast, reduceMotion]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('ematdaan_lang', lang);
  };
  const setTextSize = (s: 'sm' | 'base' | 'lg') => {
    setTextSizeState(s);
    localStorage.setItem('ematdaan_textsize', s);
  };
  const setHighContrast = (v: boolean) => {
    setHighContrastState(v);
    localStorage.setItem('ematdaan_hc', v ? '1' : '0');
  };
  const setReduceMotion = (v: boolean) => {
    setReduceMotionState(v);
    localStorage.setItem('ematdaan_rm', v ? '1' : '0');
  };

  const updateLastReceipt = (r: Receipt | null) => {
    setLastReceipt(r);
    if (r) sessionStorage.setItem('ematdaan_last_receipt', JSON.stringify(r));
    else sessionStorage.removeItem('ematdaan_last_receipt');
  };

  return (
    <AppContext.Provider
      value={{
        ready,
        initError,
        election,
        refreshElection,
        voterSession,
        refreshVoterSession,
        selectedCandidateId,
        setSelectedCandidateId,
        lastReceipt,
        setLastReceipt: updateLastReceipt,
        adminSession,
        refreshAdminSession,
        language,
        setLanguage,
        textSize,
        setTextSize,
        highContrast,
        setHighContrast,
        reduceMotion,
        setReduceMotion,
        toasts,
        addToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
