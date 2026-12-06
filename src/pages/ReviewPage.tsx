import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { votingService } from '../services';
import { encryptBallotWithPublicKey } from '../utils/crypto';
import type { Candidate } from '../types/voting';
import { AlertBanner, Badge, Button, Card, EmptyState } from '../components/ui';

export default function ReviewPage() {
  const {
    language,
    election,
    voterSession,
    selectedCandidateId,
    setLastReceipt,
    refreshVoterSession,
    addToast,
  } = useApp();
  const t = useTranslations(language);
  const navigate = useNavigate();

  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [stage, setStage] = useState<'idle' | 'plain' | 'encrypted' | 'ledger'>('idle');
  const [previewCipher, setPreviewCipher] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!election || !selectedCandidateId) return;
    votingService.getCandidates(election.id).then((list) => {
      setCandidate(list.find((c) => c.id === selectedCandidateId) ?? null);
    });
  }, [election, selectedCandidateId]);

  if (!voterSession) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Lock size={26} />}
          title="Login Required"
          description="Log in before reviewing and casting a vote."
          action={<Link to="/login"><Button variant="saffron">Go to Login</Button></Link>}
        />
      </div>
    );
  }

  if (!selectedCandidateId || !candidate) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<ShieldCheck size={26} />}
          title="No Candidate Selected"
          description="Pick a candidate on the digital ballot before reviewing."
          action={<Link to="/ballot"><Button variant="primary">Return to Ballot</Button></Link>}
        />
      </div>
    );
  }

  async function handleEncryptAndCast() {
    if (!election || !candidate) return;
    setError(null);
    setStage('plain');

    try {
      const cipherPreview = await encryptBallotWithPublicKey(election.publicKey, candidate.id);
      setPreviewCipher(cipherPreview.slice(0, 72) + '…');
      await new Promise((r) => setTimeout(r, 700));
      setStage('encrypted');

      await new Promise((r) => setTimeout(r, 800));
      const receipt = await votingService.castBallot(candidate.id, 'web');
      setStage('ledger');
      setLastReceipt(receipt);
      await refreshVoterSession();
      addToast('Ballot sealed in ledger', `Recorded at Block #${receipt.idx}`, 'success');
      setTimeout(() => navigate('/receipt'), 700);
    } catch (err) {
      setStage('idle');
      setError((err as Error).message);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">{t.review.title}</h1>
        <p className="text-sm text-slate-600 mt-1">{t.review.subtitle}</p>
      </div>

      {error && <AlertBanner variant="error" title="Cast Failed">{error}</AlertBanner>}

      <Card className="space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {t.review.selectedLabel}
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-2xl text-white font-bold text-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: candidate.avatarColor }}
          >
            {candidate.symbolEmoji}
          </div>
          <div>
            <div className="font-extrabold text-lg text-[#0B1F3A]">{candidate.name}</div>
            {candidate.party && <div className="text-xs text-slate-600">{candidate.party}</div>}
          </div>
        </div>

        {stage !== 'idle' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-2.5 p-4 rounded-2xl bg-[#0B1F3A] text-white font-mono text-xs"
          >
            <div className="flex items-center gap-2">
              <Badge variant="saffron">1. Plain Choice</Badge>
              <span>{`{ candidateId: "${candidate.id}", nonce: "••••" }`}</span>
            </div>
            {(stage === 'encrypted' || stage === 'ledger') && (
              <div className="flex items-start gap-2">
                <Badge variant="purple">2. RSA-OAEP 2048</Badge>
                <span className="break-all text-emerald-300">{previewCipher}</span>
              </div>
            )}
            {stage === 'ledger' && (
              <div className="flex items-center gap-2 text-[#138808] bg-emerald-100 px-3 py-1.5 rounded-xl font-sans font-bold">
                <CheckCircle2 size={16} /> Added to tamper-evident ledger!
              </div>
            )}
          </motion.div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link to="/ballot" className="sm:w-1/3">
            <Button type="button" variant="outline" disabled={stage !== 'idle'} className="w-full">
              {t.review.backBtn}
            </Button>
          </Link>
          <Button
            type="button"
            variant="success"
            disabled={stage !== 'idle'}
            onClick={handleEncryptAndCast}
            className="flex-1"
          >
            <Lock size={16} />
            <span>{stage === 'idle' ? t.review.encryptCastBtn : 'Encrypting & Sealing…'}</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
