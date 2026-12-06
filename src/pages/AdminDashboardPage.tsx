import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Server,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/useApp';
import { isSupabaseConfigured, supabase, votingService } from '../services';
import type {
  AuditLogEntry,
  BallotBlock,
  Candidate,
  Election,
  MaskedVoterRow,
  SecurityEvent,
  ServerNode,
  TrusteeApproval,
} from '../types/voting';
import { AlertBanner, Badge, Button, Card, EmptyState, SimulatedBadge, SkeletonCard } from '../components/ui';

type AdminTab = 'overview' | 'setup' | 'voters' | 'threats' | 'tamper' | 'trustees' | 'logs';

export default function AdminDashboardPage() {
  const { adminSession, refreshAdminSession, refreshElection, addToast } = useApp();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [elecData, setElecData] = useState<Election | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [voterRoll, setVoterRoll] = useState<MaskedVoterRow[]>([]);
  const [blocks, setBlocks] = useState<BallotBlock[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [nodes, setNodes] = useState<ServerNode[]>([]);
  const [trustees, setTrustees] = useState<TrusteeApproval[]>([]);

  // Election setup form
  const [titleInput, setTitleInput] = useState('');
  const [postInput, setPostInput] = useState('');
  const [newCandName, setNewCandName] = useState('');
  const [newCandParty, setNewCandParty] = useState('');
  const [newCandEmoji, setNewCandEmoji] = useState('🌟');
  const [newCandManifesto, setNewCandManifesto] = useState('');
  const [newCandPhoto, setNewCandPhoto] = useState<string | null>(null);

  // Voter roll filter
  const [voterSearch, setVoterSearch] = useState('');
  const [voterFilter, setVoterFilter] = useState<'all' | 'registered' | 'unregistered' | 'voted'>('all');

  // Tamper test
  const [tamperIdx, setTamperIdx] = useState<number>(1);
  // Audit log filter
  const [logFilter, setLogFilter] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadAll = useCallback(async () => {
    try {
      const elec = await votingService.getElection();
      setElecData(elec);
      setTitleInput(elec.title);
      setPostInput(elec.post);
      setNowMs(Date.now());

      const [cands, blks, nodesList, trList] = await Promise.all([
        votingService.getCandidates(elec.id),
        votingService.getLedgerBlocks(elec.id),
        votingService.getServerNodes(),
        votingService.getTrusteeApprovals(elec.id),
      ]);
      setCandidates(cands);
      setBlocks(blks);
      setNodes(nodesList);
      setTrustees(trList);

      if (adminSession?.role === 'admin') {
        const [roll, sec, logs] = await Promise.all([
          votingService.getMaskedVoterRoll(elec.id),
          votingService.getSecurityEvents(elec.id),
          votingService.getAuditLogs(elec.id),
        ]);
        setVoterRoll(roll);
        setSecurityEvents(sec);
        setAuditLogs(logs);
      }
    } catch (err) {
      addToast('Dashboard load error', (err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminSession?.role, addToast]);

  useEffect(() => {
    if (!adminSession) return;
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    const tick = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [adminSession, loadAll]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !adminSession) return;
    const sb = supabase;
    const ch = sb
      .channel('admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'security_events' }, () => { void loadAll(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'server_nodes' }, () => { void loadAll(); })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [adminSession, loadAll]);

  if (!adminSession) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<ShieldAlert size={28} />}
          title="Admin Authentication Required"
          description="Sign in with demo admin or trustee credentials to view the control centre."
          action={<Link to="/admin/login"><Button variant="primary">Go to Admin Login</Button></Link>}
        />
      </div>
    );
  }

  async function handleLogout() {
    await votingService.logoutAdmin();
    await refreshAdminSession();
    navigate('/admin/login');
  }

  async function handleSaveElectionMeta(e: React.FormEvent) {
    e.preventDefault();
    try {
      await votingService.updateElection({ title: titleInput, post: postInput });
      await refreshElection();
      await loadAll();
      addToast('Election updated', 'Title and post saved.', 'success');
    } catch (err) {
      addToast('Update failed', (err as Error).message, 'error');
    }
  }

  async function handleOpenElection() {
    if (!elecData) return;
    await handleToggleElectionField({ status: 'open' });
  }

  async function handleToggleElectionField(patch: Partial<Election>) {
    try {
      await votingService.updateElection(patch);
      await refreshElection();
      await loadAll();
      addToast('Election status updated', undefined, 'success');
    } catch (err) {
      addToast('Update failed', (err as Error).message, 'error');
    }
  }

  async function handleAddCandidate(e: React.FormEvent) {
    e.preventDefault();
    if (!newCandName.trim()) return;
    try {
      await votingService.upsertCandidate({
        name: newCandName.trim(),
        party: newCandParty.trim() || 'Independent',
        symbolEmoji: newCandEmoji || '🌟',
        manifesto: newCandManifesto.trim() || 'Committed to campus progress.',
        photoUrl: newCandPhoto,
        avatarColor: '#0B1F3A',
        isNota: false,
        sortOrder: candidates.length + 1,
      });
      setNewCandName('');
      setNewCandParty('');
      setNewCandManifesto('');
      setNewCandPhoto(null);
      await loadAll();
      addToast('Candidate added', undefined, 'success');
    } catch (err) {
      addToast('Failed to add candidate', (err as Error).message, 'error');
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await votingService.uploadCandidatePhoto(file);
      setNewCandPhoto(url);
      addToast('Photo ready', 'Candidate photo attached.', 'success');
    } catch (err) {
      addToast('Photo upload failed', (err as Error).message, 'error');
    }
  }

  async function handleDeleteCandidate(id: string) {
    try {
      await votingService.deleteCandidate(id);
      await loadAll();
      addToast('Candidate removed', undefined, 'info');
    } catch (err) {
      addToast('Cannot delete candidate', (err as Error).message, 'error');
    }
  }

  async function handleSimulateAttack(type: 'ddos' | 'otp_bruteforce' | 'tamper' | 'restore') {
    try {
      await votingService.simulateAttack(type);
      await loadAll();
      addToast(
        type === 'restore' ? 'Nodes restored' : 'Simulation triggered',
        type === 'ddos' ? 'Node 1 down; traffic failed over automatically.' : 'Check Threat Monitor feed.',
        type === 'restore' ? 'success' : 'warning'
      );
    } catch (err) {
      addToast('Simulation error', (err as Error).message, 'error');
    }
  }

  async function handleTamperBlock() {
    try {
      await votingService.tamperBlock(tamperIdx);
      await loadAll();
      addToast(`Block #${tamperIdx} tampered`, 'Visit /audit to observe the red broken-chain banner.', 'warning');
    } catch (err) {
      addToast('Tamper failed', (err as Error).message, 'error');
    }
  }

  async function handleRestoreLedger() {
    try {
      await votingService.restoreLedger();
      await loadAll();
      addToast('Ledger restored', 'Original ciphertexts restored; /audit chain is green again.', 'success');
    } catch (err) {
      addToast('Restore failed', (err as Error).message, 'error');
    }
  }

  async function handleApproveTrustee(idx: number) {
    try {
      await votingService.approveDecryption(idx);
      await loadAll();
      addToast('Decryption approved', `Trustee #${idx} recorded approval.`, 'success');
    } catch (err) {
      addToast('Approval failed', (err as Error).message, 'error');
    }
  }

  function exportCsv(filename: string, headers: string[], rows: string[][]) {
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeVotes = blocks.filter((b) => b.idx > 0 && b.status === 'active').length;
  const registeredCount = voterRoll.filter((v) => v.registered).length;
  const turnoutPct = voterRoll.length > 0 ? Math.round((activeVotes / voterRoll.length) * 1000) / 10 : 0;
  const highAlerts = securityEvents.filter((s) => s.severity === 'high').length;
  const nodeDown = nodes.some((n) => n.status === 'down');

  // Build votes-over-time series from active blocks
  const timeBuckets: Record<string, number> = {};
  for (const b of blocks.filter((x) => x.idx > 0 && x.status === 'active')) {
    const label = new Date(b.tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    timeBuckets[label] = (timeBuckets[label] ?? 0) + 1;
  }
  let cumulative = 0;
  const votesSeries = Object.entries(timeBuckets).map(([time, count]) => {
    cumulative += count;
    return { time, votes: cumulative };
  });

  const filteredRoll = voterRoll.filter((v) => {
    const matchesText =
      !voterSearch ||
      v.fullName.toLowerCase().includes(voterSearch.toLowerCase()) ||
      v.maskedVoterCode.toLowerCase().includes(voterSearch.toLowerCase());
    if (!matchesText) return false;
    if (voterFilter === 'registered') return v.registered;
    if (voterFilter === 'unregistered') return !v.registered;
    if (voterFilter === 'voted') return v.hasVoted;
    return true;
  });

  const filteredLogs = auditLogs.filter(
    (l) =>
      !logFilter ||
      l.eventType.toLowerCase().includes(logFilter.toLowerCase()) ||
      l.actorRole.toLowerCase().includes(logFilter.toLowerCase())
  );

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'setup', label: 'Election Setup', icon: <Settings size={17} /> },
    { id: 'voters', label: 'Voter Roll', icon: <Users size={17} /> },
    { id: 'threats', label: 'Threat Monitor', icon: <Activity size={17} /> },
    { id: 'tamper', label: 'Tamper Test', icon: <AlertTriangle size={17} /> },
    { id: 'trustees', label: 'Trustee Cert.', icon: <KeyRound size={17} /> },
    { id: 'logs', label: 'Audit Log', icon: <FileText size={17} /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Mobile Sidebar Toggle */}
        <div className="lg:hidden flex items-center justify-between bg-white p-3 rounded-2xl border border-slate-200">
          <div className="font-bold text-sm text-[#0B1F3A]">Admin: {adminSession.email}</div>
          <Button variant="outline" size="sm" onClick={() => setSidebarOpen((o) => !o)}>
            {sidebarOpen ? <X size={16} /> : <Menu size={16} />} Menu
          </Button>
        </div>

        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } lg:block w-full lg:w-64 shrink-0 bg-[#0B1F3A] text-white rounded-2xl p-4 space-y-2 h-fit`}
        >
          <div className="px-2 py-2 border-b border-white/10 mb-2">
            <div className="text-xs uppercase tracking-wider text-[#FF9933] font-bold">
              {adminSession.role.toUpperCase()} PANEL
            </div>
            <div className="text-xs text-slate-300 truncate mt-0.5">{adminSession.email}</div>
          </div>

          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-medium cursor-pointer transition-colors ${
                tab === item.id ? 'bg-[#FF9933] text-[#0B1F3A] font-bold' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}

          <div className="pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-sm text-red-300 hover:bg-white/10 cursor-pointer"
            >
              <LogOut size={16} /> Sign Out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-6">
          {loading ? (
            <SkeletonCard />
          ) : (
            <>
              {/* 1. OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="text-2xl font-extrabold text-[#0B1F3A]">Election Overview</h1>
                    <Badge variant={elecData?.status === 'open' ? 'green' : 'red'}>
                      Status: {elecData?.status?.toUpperCase()}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                      <div className="text-xs text-slate-500 font-semibold uppercase">Registered</div>
                      <div className="text-2xl font-extrabold text-[#0B1F3A] mt-1">{registeredCount} / {voterRoll.length || 60}</div>
                    </Card>
                    <Card>
                      <div className="text-xs text-slate-500 font-semibold uppercase">Active Votes</div>
                      <div className="text-2xl font-extrabold text-[#138808] mt-1">{activeVotes}</div>
                    </Card>
                    <Card>
                      <div className="text-xs text-slate-500 font-semibold uppercase">Turnout</div>
                      <div className="text-2xl font-extrabold text-[#0B1F3A] mt-1">{turnoutPct}%</div>
                    </Card>
                    <Card>
                      <div className="text-xs text-slate-500 font-semibold uppercase">High Alerts</div>
                      <div className="text-2xl font-extrabold text-red-600 mt-1">{highAlerts}</div>
                    </Card>
                  </div>

                  <Card>
                    <h2 className="font-bold text-[#0B1F3A] mb-4">Cumulative Votes Over Time</h2>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={votesSeries}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Line type="monotone" dataKey="votes" stroke="#0B1F3A" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                </div>
              )}

              {/* 2. ELECTION SETUP */}
              {tab === 'setup' && elecData && (
                <div className="space-y-6">
                  <Card className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-xl font-extrabold text-[#0B1F3A]">Election Configuration</h2>
                      <div className="flex gap-2">
                        <Button
                          variant="success"
                          size="sm"
                          disabled={elecData.status === 'open' && new Date(elecData.endsAt).getTime() > nowMs}
                          onClick={handleOpenElection}
                        >
                          Open Election
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={elecData.status === 'closed'}
                          onClick={() => handleToggleElectionField({ status: 'closed' })}
                        >
                          Close Election
                        </Button>
                      </div>
                    </div>

                    <form onSubmit={handleSaveElectionMeta} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Election Title</label>
                        <input
                          type="text"
                          value={titleInput}
                          onChange={(e) => setTitleInput(e.target.value)}
                          className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Post</label>
                        <input
                          type="text"
                          value={postInput}
                          onChange={(e) => setPostInput(e.target.value)}
                          className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap gap-4">
                        <label className="flex items-center gap-2 min-h-[44px] cursor-pointer text-sm font-medium">
                          <input
                            type="checkbox"
                            checked={elecData.liveResults}
                            onChange={(e) => handleToggleElectionField({ liveResults: e.target.checked })}
                            className="w-5 h-5 accent-[#0B1F3A]"
                          />
                          Live results visible to public
                        </label>
                        <label className="flex items-center gap-2 min-h-[44px] cursor-pointer text-sm font-medium">
                          <input
                            type="checkbox"
                            checked={elecData.allowRevote}
                            onChange={(e) => handleToggleElectionField({ allowRevote: e.target.checked })}
                            className="w-5 h-5 accent-[#0B1F3A]"
                          />
                          Allow re-voting until close
                        </label>
                      </div>
                      <div className="sm:col-span-2">
                        <Button type="submit" size="sm">Save Election Details</Button>
                      </div>
                    </form>
                  </Card>

                  {/* Candidate CRUD */}
                  <Card className="space-y-4">
                    <h3 className="font-bold text-lg text-[#0B1F3A]">Candidates ({candidates.length})</h3>
                    <div className="space-y-2">
                      {candidates.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-2xl">{c.symbolEmoji}</span>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[#0B1F3A] truncate">{c.name}</div>
                              <div className="text-xs text-slate-500 truncate">{c.party} &bull; {c.manifesto}</div>
                            </div>
                          </div>
                          {!c.isNota && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteCandidate(c.id)}
                              aria-label={`Delete ${c.name}`}
                            >
                              <Trash2 size={15} />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAddCandidate} className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Candidate Name"
                        value={newCandName}
                        onChange={(e) => setNewCandName(e.target.value)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Party / Alliance"
                        value={newCandParty}
                        onChange={(e) => setNewCandParty(e.target.value)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Symbol Emoji (e.g. 🌟)"
                        value={newCandEmoji}
                        onChange={(e) => setNewCandEmoji(e.target.value)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                      />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        aria-label="Candidate photo upload"
                      />
                      <input
                        type="text"
                        placeholder="Short one-line manifesto"
                        value={newCandManifesto}
                        onChange={(e) => setNewCandManifesto(e.target.value)}
                        className="sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                      />
                      <Button type="submit" variant="saffron" size="sm" className="sm:col-span-2">
                        <Plus size={16} /> Add Candidate
                      </Button>
                    </form>
                  </Card>
                </div>
              )}

              {/* 3. VOTER ROLL */}
              {tab === 'voters' && (
                <Card className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-extrabold text-[#0B1F3A]">Masked Electoral Roll</h2>
                      <p className="text-xs text-slate-500">Voter IDs are masked and choices are never stored with identity.</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        exportCsv(
                          'ematdaan-voter-roll.csv',
                          ['Masked Voter ID', 'Full Name', 'Registered', 'Has Voted'],
                          filteredRoll.map((v) => [v.maskedVoterCode, v.fullName, String(v.registered), String(v.hasVoted)])
                        )
                      }
                    >
                      <Download size={15} /> Export CSV
                    </Button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={voterSearch}
                        onChange={(e) => setVoterSearch(e.target.value)}
                        placeholder="Search masked ID or name…"
                        className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <select
                      value={voterFilter}
                      onChange={(e) => setVoterFilter(e.target.value as any)}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                      aria-label="Filter voters"
                    >
                      <option value="all">All ({voterRoll.length})</option>
                      <option value="registered">Registered</option>
                      <option value="unregistered">Not registered</option>
                      <option value="voted">Voted</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                          <th className="py-2 px-2">Masked Voter ID</th>
                          <th className="py-2 px-2">Name</th>
                          <th className="py-2 px-2">Registered</th>
                          <th className="py-2 px-2">Voted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRoll.map((v) => (
                          <tr key={v.id} className="border-b border-slate-100">
                            <td className="py-2.5 px-2 font-mono text-xs">{v.maskedVoterCode}</td>
                            <td className="py-2.5 px-2 font-medium">{v.fullName}</td>
                            <td className="py-2.5 px-2">
                              <Badge variant={v.registered ? 'navy' : 'neutral'}>
                                {v.registered ? 'Registered' : 'Not registered'}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-2">
                              <Badge variant={v.hasVoted ? 'green' : 'neutral'}>
                                {v.hasVoted ? 'Voted' : 'Pending'}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {/* 4. THREAT MONITOR */}
              {tab === 'threats' && (
                <div className="space-y-6">
                  <Card className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xl font-extrabold text-[#0B1F3A]">Threat Monitor</h2>
                        <p className="text-xs text-slate-500">Rule-based simulation of AI anomaly detection</p>
                      </div>
                      <SimulatedBadge />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="danger" size="sm" onClick={() => handleSimulateAttack('ddos')}>
                        Simulate DDoS
                      </Button>
                      <Button variant="saffron" size="sm" onClick={() => handleSimulateAttack('otp_bruteforce')}>
                        Simulate OTP Brute-Force
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleSimulateAttack('tamper')}>
                        Simulate Ballot Tampering Alert
                      </Button>
                      <Button variant="success" size="sm" onClick={() => handleSimulateAttack('restore')}>
                        Restore Nodes
                      </Button>
                    </div>
                  </Card>

                  {/* Server Health */}
                  <Card className="space-y-4">
                    <h3 className="font-bold text-[#0B1F3A] flex items-center gap-2">
                      <Server size={18} /> Redundant Server Health
                    </h3>
                    {nodeDown && (
                      <AlertBanner variant="warning" title="Automatic failover – voting stays available">
                        Node 1 is offline. Active voter traffic has automatically failed over to healthy redundant nodes.
                      </AlertBanner>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {nodes.map((n) => (
                        <div
                          key={n.id}
                          className={`p-4 rounded-xl border ${
                            n.status === 'up' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-[#0B1F3A]">{n.name}</span>
                            <Badge variant={n.status === 'up' ? 'green' : 'red'}>{n.status.toUpperCase()}</Badge>
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            Region: {n.region} &bull; Load: {n.loadPercent}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {/* Live Alert Feed */}
                  <Card className="space-y-3">
                    <h3 className="font-bold text-[#0B1F3A]">Security Event Feed ({securityEvents.length})</h3>
                    {securityEvents.length === 0 ? (
                      <p className="text-sm text-slate-500">No security alerts recorded.</p>
                    ) : (
                      <div className="space-y-2">
                        {securityEvents.map((ev) => (
                          <div key={ev.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={ev.severity === 'high' ? 'red' : ev.severity === 'medium' ? 'amber' : 'navy'}>
                                  {ev.severity.toUpperCase()}
                                </Badge>
                                <span className="font-bold text-sm text-[#0B1F3A]">{ev.type}</span>
                                {ev.simulated && <SimulatedBadge />}
                              </div>
                              <p className="text-xs text-slate-700 mt-1">{ev.message}</p>
                            </div>
                            <span className="text-[11px] text-slate-500 whitespace-nowrap">
                              {new Date(ev.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              )}

              {/* 5. TAMPER TEST */}
              {tab === 'tamper' && (
                <Card className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-extrabold text-[#0B1F3A]">Tamper-Evidence Demonstration</h2>
                    <SimulatedBadge label="DEMO TEST" />
                  </div>
                  <p className="text-sm text-slate-600">
                    Pick any ballot block and alter its stored ciphertext <strong>without recomputing the SHA-256 hash</strong>.
                    Then visit <Link to="/audit" className="underline font-bold text-[#0B1F3A]">/audit</Link> to see the public verifier detect the exact broken block.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                    <div className="flex-1">
                      <label htmlFor="tamper-block-select" className="block text-xs font-bold text-slate-600 mb-1">
                        Select Block to Tamper
                      </label>
                      <select
                        id="tamper-block-select"
                        value={tamperIdx}
                        onChange={(e) => setTamperIdx(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        {blocks
                          .filter((b) => b.idx > 0)
                          .map((b) => (
                            <option key={b.idx} value={b.idx}>
                              Block #{b.idx} ({b.status}) — {b.hash.slice(0, 14)}…
                            </option>
                          ))}
                      </select>
                    </div>
                    <Button variant="danger" onClick={handleTamperBlock}>
                      Tamper with Block #{tamperIdx}
                    </Button>
                    <Button variant="success" onClick={handleRestoreLedger}>
                      Restore Ledger
                    </Button>
                  </div>
                </Card>
              )}

              {/* 6. TRUSTEE CERTIFICATION */}
              {tab === 'trustees' && (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-extrabold text-[#0B1F3A]">Trustee Decryption Certification</h2>
                      <p className="text-xs text-slate-500">
                        Threshold simulation: at least <strong>2 of 3 trustees</strong> must approve decryption when Live Results is OFF.
                      </p>
                    </div>
                    <SimulatedBadge label="THRESHOLD SIM" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {trustees.map((tr) => (
                      <div
                        key={tr.id}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          tr.approved ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase text-slate-500">Trustee #{tr.trusteeIndex}</span>
                          <Badge variant={tr.approved ? 'green' : 'neutral'}>
                            {tr.approved ? 'Approved' : 'Pending'}
                          </Badge>
                        </div>
                        <div className="font-bold text-sm text-[#0B1F3A]">{tr.trusteeName}</div>
                        <div className="text-xs text-slate-500 font-mono">{tr.trusteeEmail}</div>

                        {tr.approved ? (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#138808]">
                            <CheckCircle2 size={15} /> Approved {tr.approvedAt ? new Date(tr.approvedAt).toLocaleTimeString() : ''}
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleApproveTrustee(tr.trusteeIndex)}
                            className="w-full"
                          >
                            Approve Decryption
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* 7. AUDIT LOG */}
              {tab === 'logs' && (
                <Card className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold text-[#0B1F3A]">System &amp; Admin Audit Log</h2>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        exportCsv(
                          'ematdaan-audit-logs.csv',
                          ['Timestamp', 'Role', 'Event', 'Details'],
                          filteredLogs.map((l) => [l.createdAt, l.actorRole, l.eventType, JSON.stringify(l.details)])
                        )
                      }
                    >
                      <Download size={15} /> Export CSV
                    </Button>
                  </div>

                  <input
                    type="search"
                    value={logFilter}
                    onChange={(e) => setLogFilter(e.target.value)}
                    placeholder="Filter by event or role…"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />

                  <div className="space-y-2">
                    {filteredLogs.map((l) => (
                      <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <Badge variant="navy" className="mr-2">{l.actorRole}</Badge>
                          <strong className="text-[#0B1F3A]">{l.eventType}</strong>
                          <span className="text-slate-600 ml-2 font-mono">{JSON.stringify(l.details)}</span>
                        </div>
                        <span className="text-slate-500 whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
