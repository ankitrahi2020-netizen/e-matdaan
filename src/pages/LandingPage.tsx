import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Accessibility,
  ArrowRight,
  Clock,
  Cpu,
  FileCheck2,
  Fingerprint,
  Globe,
  KeyRound,
  Link2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Vote,
} from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { votingService } from '../services';
import { AlertBanner, Badge, Button, Card, SkeletonCard } from '../components/ui';

function formatTimeLeft(endsAt: string, status: string, nowMs: number): string {
  if (status === 'closed') return 'Closed';
  const diff = new Date(endsAt).getTime() - nowMs;
  if (diff <= 0) return 'Ended';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hrs}h ${mins}m`;
}

export default function LandingPage() {
  const { language, election, initError } = useApp();
  const t = useTranslations(language);
  const [stats, setStats] = useState<{ totalRegistered: number; totalVotesCast: number; endsAt: string; status: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadStats = useCallback(async () => {
    try {
      const s = await votingService.getStats();
      setStats(s);
      setError(null);
      setNowMs(Date.now());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    votingService.getStats()
      .then((s) => {
        if (!active) return;
        setStats(s);
        setError(null);
        setNowMs(Date.now());
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const timer = setInterval(() => {
      void loadStats();
    }, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadStats]);

  const journeySteps = [
    {
      step: 1,
      title: 'Registration',
      desc: 'Voter ID + Aadhaar + DigiLocker + biometrics',
      icon: UserCheck,
      color: 'bg-blue-50 text-[#0B1F3A]',
    },
    {
      step: 2,
      title: 'Secure Login',
      desc: 'OTP + biometric + face verification',
      icon: Fingerprint,
      color: 'bg-orange-50 text-[#ea841d]',
    },
    {
      step: 3,
      title: 'Digital Ballot',
      desc: 'Photos, symbols & privacy screen',
      icon: Vote,
      color: 'bg-indigo-50 text-indigo-700',
    },
    {
      step: 4,
      title: 'Encryption',
      desc: 'End-to-end RSA-OAEP 2048 in browser',
      icon: Lock,
      color: 'bg-purple-50 text-purple-700',
    },
    {
      step: 5,
      title: 'Ledger',
      desc: 'Tamper-evident SHA-256 chain storage',
      icon: Link2,
      color: 'bg-emerald-50 text-[#138808]',
    },
    {
      step: 6,
      title: 'Counting',
      desc: 'Automated, real-time verifiable tally',
      icon: Cpu,
      color: 'bg-slate-100 text-[#0B1F3A]',
    },
  ];

  const features = [
    { icon: Accessibility, title: 'Accessible UI (WCAG AA)', desc: '44px touch targets, high-contrast mode, font scaling, and Hindi/English support.' },
    { icon: Globe, title: 'Anywhere-Anytime Voting', desc: 'Helps students away from campus, migrants, and voters with mobility barriers.' },
    { icon: KeyRound, title: 'Multi-Factor Auth', desc: 'Simulated Aadhaar, DigiLocker, 6-digit OTP with lockout, and face scan.' },
    { icon: Lock, title: 'End-to-End Encryption', desc: 'Ballots are encrypted in your browser with RSA-OAEP 2048 before transmission.' },
    { icon: ShieldCheck, title: 'Tamper-Evident Ledger', desc: 'SHA-256 hash chaining exposes any post-cast alteration immediately.' },
    { icon: UserCheck, title: 'One Voter = One Vote', desc: 'Pseudonymous hashing enforces uniqueness; re-votes supersede earlier blocks.' },
    { icon: FileCheck2, title: 'Real-Time Audit Trail', desc: 'Every citizen can independently recompute ledger hashes and verify receipts.' },
    { icon: MapPin, title: 'Offline Fallback Option', desc: 'Assisted booth mode, SMS voting simulator, and paper ballot guidance.' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-10">
      {(initError || error) && (
        <AlertBanner variant="warning" title="Initialization Notice">
          {initError || error}{' '}
          <Link to="/setup" className="underline font-bold ml-1">
            Open /setup
          </Link>
        </AlertBanner>
      )}

      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F3A] via-[#122D52] to-[#0B1F3A] text-white p-7 sm:p-12 shadow-xl">
        <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-[#FF9933]/15 blur-2xl pointer-events-none" aria-hidden="true" />
        <div className="absolute -left-12 -bottom-12 w-72 h-72 rounded-full bg-[#138808]/20 blur-2xl pointer-events-none" aria-hidden="true" />

        <div className="relative z-10 max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#FF9933]">
            <span>🇮🇳 {t.landing.badge}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.15]">
            {t.landing.heroTitle}
          </h1>

          <p className="text-base sm:text-xl text-slate-200 max-w-2xl">
            {t.landing.heroSub}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link to="/login">
              <Button variant="saffron" size="lg">
                <Vote size={18} /> {t.landing.ctaVote} <ArrowRight size={16} />
              </Button>
            </Link>
            <Link to="/register">
              <Button variant="outlineLight" size="lg">
                New Voter? Register
              </Button>
            </Link>
            <Link to="/audit">
              <Button variant="outline" size="lg">
                <Search size={18} /> {t.landing.ctaAudit}
              </Button>
            </Link>
            <Link to="/admin/login">
              <Button variant="outlineLight" size="lg">
                {t.landing.ctaAdmin}
              </Button>
            </Link>
          </div>

          {election && (() => {
            const isOpenNow = election.status === 'open' && new Date(election.endsAt).getTime() > nowMs;
            return (
              <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <Badge variant={isOpenNow ? 'green' : 'red'}>
                  {isOpenNow ? '● Election Open' : '● Election Closed'}
                </Badge>
                <span>
                  Demo Scenario: <strong className="text-white">{election.title}</strong> ({election.post})
                </span>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Live Stats Strip */}
      <section aria-label="Election statistics">
        {loading && !stats ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0B1F3A] flex items-center justify-center shrink-0">
                <Users size={24} />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.landing.registeredLabel}</div>
                <div className="text-2xl font-extrabold text-[#0B1F3A]">{stats?.totalRegistered ?? 0}</div>
              </div>
            </Card>
            <Card className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#138808] flex items-center justify-center shrink-0">
                <Vote size={24} />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.landing.votesCastLabel}</div>
                <div className="text-2xl font-extrabold text-[#138808]">{stats?.totalVotesCast ?? 0}</div>
              </div>
            </Card>
            <Card className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#ea841d] flex items-center justify-center shrink-0">
                <Clock size={24} />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.landing.timeLeftLabel}</div>
                <div className="text-2xl font-extrabold text-[#0B1F3A]">
                  {stats ? formatTimeLeft(stats.endsAt, stats.status, nowMs) : '—'}
                </div>
              </div>
            </Card>
          </div>
        )}
      </section>

      {/* Journey of a Vote - 6 animated steps */}
      <section aria-labelledby="journey-heading" className="space-y-5">
        <div>
          <h2 id="journey-heading" className="text-2xl font-extrabold text-[#0B1F3A]">
            {t.landing.journeyTitle}
          </h2>
          <p className="text-sm text-slate-600 mt-1">{t.landing.journeySub}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {journeySteps.map((s, idx) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.step}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
              >
                <Card className="h-full flex items-start gap-4 hover:shadow-md transition-shadow">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${s.color}`}>
                    <Icon size={22} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#FF9933] uppercase tracking-wider">Step {s.step}</div>
                    <h3 className="font-bold text-[#0B1F3A] text-base mt-0.5">{s.title}</h3>
                    <p className="text-sm text-slate-600 mt-1">{s.desc}</p>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 8 Key-feature Cards */}
      <section aria-labelledby="features-heading" className="space-y-5">
        <div>
          <h2 id="features-heading" className="text-2xl font-extrabold text-[#0B1F3A]">
            {t.landing.featuresTitle}
          </h2>
          <p className="text-sm text-slate-600 mt-1">{t.landing.featuresSub}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="flex flex-col gap-2.5 hover:border-[#0B1F3A]/30 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#0B1F3A]/5 text-[#0B1F3A] flex items-center justify-center">
                  <Icon size={20} />
                </div>
                <h3 className="font-bold text-sm text-[#0B1F3A]">{f.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
