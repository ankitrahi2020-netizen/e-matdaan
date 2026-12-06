import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, RefreshCw, ShieldAlert, Users, Vote } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { votingService } from '../services';
import type { TallyResponse } from '../types/voting';
import { AlertBanner, Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';

export default function ResultsPage() {
  const { language, election } = useApp();
  const t = useTranslations(language);

  const [tally, setTally] = useState<TallyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTally = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const elec = election ?? (await votingService.getElection());
      const res = await votingService.getTally(elec.id);
      setTally(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [election]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const elec = election ?? (await votingService.getElection());
        const res = await votingService.getTally(elec.id);
        if (active) {
          setTally(res);
          setError(null);
        }
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    const interval = setInterval(() => {
      void fetchTally(true);
    }, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [election, fetchTally]);

  if (loading && !tally) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <AlertBanner variant="error" title="Unable to load results">
          {error}{' '}
          <button onClick={() => fetchTally(false)} className="underline font-bold ml-2 cursor-pointer">
            {t.common.retry}
          </button>
        </AlertBanner>
      </div>
    );
  }

  if (!tally) return null;

  if (tally.state === 'awaiting_certification' || tally.state === 'hidden') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <EmptyState
          icon={<ShieldAlert size={28} />}
          title={t.results.awaiting}
          description={`Live results are hidden. Final tally requires ${tally.requiredApprovals} of 3 trustee decryption approvals (currently ${tally.approvals}/${tally.requiredApprovals}).`}
          action={
            <Button variant="outline" onClick={() => fetchTally(false)}>
              <RefreshCw size={15} /> Refresh Status
            </Button>
          }
        />
      </div>
    );
  }

  const sortedCandidates = [...tally.candidates].sort((a, b) => b.votes - a.votes);
  const leader = sortedCandidates.find((c) => !c.isNota) ?? sortedCandidates[0];
  const notVotedCount = Math.max(0, tally.totalRegistered - tally.totalVotesCast);
  const turnoutDonut = [
    { name: 'Voted (Active)', value: tally.totalVotesCast, color: '#138808' },
    { name: 'Not Yet Voted', value: notVotedCount, color: '#E2E8F0' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={tally.electionStatus === 'open' ? 'green' : 'red'}>
              {tally.electionStatus === 'open' ? `● ${t.results.live}` : t.results.closed}
            </Badge>
            <span className="text-xs text-slate-500">Auto-refreshes every 5s</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
            {t.results.title} — {election?.title}
          </h1>
          <p className="text-sm text-slate-600">Post: {election?.post}</p>
        </div>

        <Button variant="outline" size="sm" onClick={() => fetchTally(false)}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            <Users size={14} /> {t.results.registered}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] mt-1">{tally.totalRegistered}</div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            <Vote size={14} /> {t.results.votesCast}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#138808] mt-1">{tally.totalVotesCast}</div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            <CheckCircle2 size={14} /> {t.results.turnout}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] mt-1">{tally.turnoutPercent}%</div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            <Clock size={14} /> {t.results.nota}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-700 mt-1">{tally.notaVotes}</div>
        </Card>
      </div>

      {/* Leading Candidate Card */}
      {leader && (
        <Card className="bg-gradient-to-r from-[#0B1F3A] to-[#16335B] text-white border-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#FF9933] text-[#0B1F3A] flex items-center justify-center text-3xl shrink-0">
                {leader.symbolEmoji}
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#FF9933] flex items-center gap-1.5">
                  <Award size={14} /> {t.results.leading}
                </div>
                <div className="text-xl sm:text-2xl font-extrabold mt-0.5">{leader.name}</div>
                <div className="text-xs text-slate-300">{leader.party}</div>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-3xl font-extrabold">{leader.votes}</div>
              <div className="text-xs text-slate-300">
                {tally.totalVotesCast > 0 ? Math.round((leader.votes / tally.totalVotesCast) * 1000) / 10 : 0}% of active ballots
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <h2 className="font-bold text-[#0B1F3A] mb-4">Votes per Candidate</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tally.candidates} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-12} textAnchor="end" height={50} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="votes" radius={[8, 8, 0, 0]}>
                  {tally.candidates.map((c) => (
                    <Cell key={c.candidateId} fill={c.isNota ? '#64748B' : '#0B1F3A'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-bold text-[#0B1F3A] mb-4">Voter Turnout</h2>
          <div className="h-64 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={turnoutDonut}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {turnoutDonut.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 text-xs text-slate-600 mt-1">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#138808]" /> Voted ({tally.totalVotesCast})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-200" /> Remaining ({notVotedCount})
              </span>
            </div>
          </div>
        </Card>
      </div>

      <AlertBanner variant="info">
        {t.results.note}
        {tally.spoiledVotes > 0 && ` (${tally.spoiledVotes} undecryptable/spoiled block(s) excluded.)`}
      </AlertBanner>
    </div>
  );
}
