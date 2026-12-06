import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Volume2, VolumeX, Vote } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { votingService } from '../services';
import type { Candidate } from '../types/voting';
import { AlertBanner, Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

export default function BallotPage() {
  const {
    language,
    election,
    voterSession,
    selectedCandidateId,
    setSelectedCandidateId,
    refreshElection,
  } = useApp();
  const t = useTranslations(language);
  const navigate = useNavigate();

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [privacyScreen, setPrivacyScreen] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadBallot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshElection();
      const elec = await votingService.getElection();
      const list = await votingService.getCandidates(elec.id);
      setCandidates(list);
      setNowMs(Date.now());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [refreshElection]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshElection();
        const elec = await votingService.getElection();
        const list = await votingService.getCandidates(elec.id);
        if (active) {
          setCandidates(list);
          setError(null);
          setNowMs(Date.now());
        }
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    const tick = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      active = false;
      clearInterval(tick);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [refreshElection]);

  function handleReadAloud() {
    if (!('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = [
      `${election?.title ?? 'Student Council Election 2026'}, Post: ${election?.post ?? 'President'}.`,
      ...candidates.map((c, idx) => `Option ${idx + 1}: ${c.name}, ${c.party}. ${c.manifesto}`),
    ].join(' ');
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  }

  if (!voterSession) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Lock size={26} />}
          title="Secure Login Required"
          description="Please complete 3-factor voter login before accessing your digital ballot."
          action={
            <Link to="/login">
              <Button variant="saffron">Go to Voter Login</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8">
        <AlertBanner variant="error" title="Could not load ballot">
          {error}{' '}
          <button onClick={loadBallot} className="underline font-bold ml-2 cursor-pointer">
            {t.common.retry}
          </button>
        </AlertBanner>
      </div>
    );
  }

  const isClosed =
    !election || election.status !== 'open' || nowMs > new Date(election.endsAt).getTime();

  if (isClosed) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Vote size={28} />}
          title={t.ballot.closedTitle}
          description={t.ballot.closedDesc}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/results">
                <Button variant="primary">View Results</Button>
              </Link>
              <Link to="/audit">
                <Button variant="outline">Public Audit</Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const timeLeftMs = Math.max(0, new Date(election.endsAt).getTime() - nowMs);
  const hrsLeft = Math.floor(timeLeftMs / 3600000);
  const minsLeft = Math.floor((timeLeftMs % 3600000) / 60000);
  const blurred = privacyScreen && !peeking;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <Card className="bg-[#0B1F3A] text-white border-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Badge variant="saffron" className="mb-2">
              {election.post}
            </Badge>
            <h1 className="text-2xl font-extrabold">{election.title}</h1>
            <p className="text-xs text-slate-300 mt-1">
              Voter: <strong>{voterSession.fullName}</strong> ({voterSession.voterCode}) &bull; Time left:{' '}
              <strong>
                {hrsLeft}h {minsLeft}m
              </strong>
            </p>
          </div>
          {voterSession.hasVoted && (
            <Badge variant="green">Re-voting allowed — newest vote counts</Badge>
          )}
        </div>
      </Card>

      {/* Toolbar: Privacy Screen + Read Aloud */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={privacyScreen ? 'saffron' : 'outline'}
            size="sm"
            onClick={() => setPrivacyScreen((p) => !p)}
            aria-pressed={privacyScreen}
          >
            {privacyScreen ? <EyeOff size={16} /> : <Eye size={16} />}
            <span>{privacyScreen ? t.ballot.privacyOn : t.ballot.privacyOff}</span>
          </Button>

          {privacyScreen && (
            <button
              type="button"
              onMouseDown={() => setPeeking(true)}
              onMouseUp={() => setPeeking(false)}
              onMouseLeave={() => setPeeking(false)}
              onTouchStart={() => setPeeking(true)}
              onTouchEnd={() => setPeeking(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') setPeeking(true);
              }}
              onKeyUp={() => setPeeking(false)}
              className="min-h-[44px] px-4 rounded-xl bg-[#0B1F3A] text-white text-sm font-semibold cursor-pointer select-none"
            >
              👁️ {t.ballot.holdToPeek}
            </button>
          )}
        </div>

        {'speechSynthesis' in window && (
          <Button type="button" variant="outline" size="sm" onClick={handleReadAloud}>
            {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{speaking ? t.ballot.stopReading : t.ballot.readAloud}</span>
          </Button>
        )}
      </div>

      {/* Candidate Radio Cards */}
      <div
        role="radiogroup"
        aria-label={`Candidates for ${election.post}`}
        className={`space-y-3 transition-all ${blurred ? 'blur-md select-none' : ''}`}
      >
        {candidates.map((c) => {
          const selected = selectedCandidateId === c.id;
          return (
            <div
              key={c.id}
              role="radio"
              aria-checked={selected}
              tabIndex={0}
              onClick={() => !blurred && setSelectedCandidateId(c.id)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !blurred) {
                  e.preventDefault();
                  setSelectedCandidateId(c.id);
                }
              }}
              className={`min-h-[76px] p-4 rounded-2xl border-2 flex items-center gap-4 cursor-pointer transition-all bg-white ${
                selected
                  ? 'border-[#0B1F3A] bg-blue-50/40 shadow-md'
                  : 'border-slate-200 hover:border-slate-400'
              }`}
            >
              {/* Photo or coloured initials avatar */}
              {c.photoUrl ? (
                <img
                  src={c.photoUrl}
                  alt={c.name}
                  className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-slate-200"
                />
              ) : (
                <div
                  className="w-14 h-14 rounded-2xl text-white font-extrabold text-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: c.avatarColor }}
                  aria-hidden="true"
                >
                  {c.isNota ? '🚫' : getInitials(c.name)}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl" aria-hidden="true">
                    {c.symbolEmoji}
                  </span>
                  <span className="font-bold text-base text-[#0B1F3A]">{c.name}</span>
                  {c.party && <Badge variant="neutral">{c.party}</Badge>}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">{c.manifesto}</p>
              </div>

              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selected ? 'border-[#0B1F3A] bg-[#0B1F3A]' : 'border-slate-300'
                }`}
                aria-hidden="true"
              >
                {selected && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
              </div>
            </div>
          );
        })}
      </div>

      {/* Review CTA */}
      <div className="flex justify-end pt-2">
        <Button
          type="button"
          size="lg"
          variant="saffron"
          disabled={!selectedCandidateId}
          onClick={() => navigate('/review')}
          className="w-full sm:w-auto"
        >
          {t.ballot.reviewBtn}
        </Button>
      </div>
    </div>
  );
}
