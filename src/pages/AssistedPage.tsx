import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MapPin, MessageSquare, Send, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../context/useApp';
import { votingService } from '../services';
import type { Candidate, Receipt } from '../types/voting';
import { AlertBanner, Badge, Button, Card, SimulatedBadge } from '../components/ui';

export default function AssistedPage() {
  const { election, setLastReceipt, addToast } = useApp();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [smsVoterCode, setSmsVoterCode] = useState('EMD1000031');
  const [smsInput, setSmsInput] = useState('VOTE 1');
  const [smsThread, setSmsThread] = useState<Array<{ from: 'user' | 'system'; text: string }>>([
    {
      from: 'system',
      text: 'E-Matdaan SMS Gateway (Simulated): Reply "VOTE <1-5>" to cast your encrypted ballot.',
    },
  ]);

  // Assisted Booth State (one question per screen)
  const [boothStep, setBoothStep] = useState<0 | 1 | 2>(0);
  const [boothVoterCode, setBoothVoterCode] = useState('EMD1000032');
  const [boothIndex, setBoothIndex] = useState(0);
  const [boothSelectedId, setBoothSelectedId] = useState<string | null>(null);
  const [boothReceipt, setBoothReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const elec = election ?? (await votingService.getElection());
      const list = await votingService.getCandidates(elec.id);
      if (active) setCandidates(list);
    };
    void load();
    return () => {
      active = false;
    };
  }, [election]);

  async function handleSendSms(e: React.FormEvent) {
    e.preventDefault();
    const raw = smsInput.trim().toUpperCase();
    setSmsThread((prev) => [...prev, { from: 'user', text: `${smsVoterCode}: ${raw}` }]);

    const match = raw.match(/^VOTE\s+(\d+)$/);
    if (!match) {
      setSmsThread((prev) => [
        ...prev,
        { from: 'system', text: 'Invalid syntax. Send "VOTE 1" through "VOTE ' + candidates.length + '".' },
      ]);
      return;
    }

    const choiceIdx = Number(match[1]) - 1;
    const picked = candidates[choiceIdx];
    if (!picked) {
      setSmsThread((prev) => [
        ...prev,
        { from: 'system', text: `Candidate #${match[1]} not found. Valid range: 1 to ${candidates.length}.` },
      ]);
      return;
    }

    try {
      const receipt = await votingService.castSmsOrAssistedBallot(smsVoterCode, picked.id, 'sms');
      setLastReceipt(receipt);
      setSmsThread((prev) => [
        ...prev,
        {
          from: 'system',
          text: `CONFIRMED: Vote encrypted & recorded at Block #${receipt.idx}. Receipt: ${receipt.hash.slice(0, 18)}…`,
        },
      ]);
      addToast('SMS Ballot Recorded', `Block #${receipt.idx} added to ledger.`, 'success');
    } catch (err) {
      setSmsThread((prev) => [...prev, { from: 'system', text: `ERROR: ${(err as Error).message}` }]);
    }
  }

  async function handleBoothCast() {
    if (!boothSelectedId) return;
    try {
      const receipt = await votingService.castSmsOrAssistedBallot(boothVoterCode, boothSelectedId, 'assisted');
      setBoothReceipt(receipt);
      setLastReceipt(receipt);
      setBoothStep(2);
      addToast('Assisted vote recorded', `Block #${receipt.idx}`, 'success');
    } catch (err) {
      addToast('Assisted vote error', (err as Error).message, 'error');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
          Inclusive, Assisted &amp; Offline Fallback Channels
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Bridging the digital divide so voters without reliable smartphones or internet can still participate safely.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* (a) SMS Voting Simulator */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#0B1F3A] flex items-center gap-2">
              <MessageSquare size={18} /> SMS Voting Simulator
            </h2>
            <SimulatedBadge />
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <strong>Candidate Codes:</strong>{' '}
            {candidates.map((c, idx) => (
              <span key={c.id} className="inline-block mr-3">
                <code>{idx + 1}</code> = {c.symbolEmoji} {c.name}
              </span>
            ))}
          </div>

          {/* Phone-style UI */}
          <div className="mx-auto max-w-sm rounded-3xl border-4 border-[#0B1F3A] bg-slate-900 p-3 text-white shadow-xl space-y-3">
            <div className="text-center text-[11px] text-slate-400 font-mono border-b border-slate-700 pb-2">
              SHORTCODE: 1950-EMATDAAN
            </div>

            <div className="h-56 overflow-y-auto space-y-2 pr-1">
              {smsThread.map((m, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-2xl text-xs max-w-[85%] ${
                    m.from === 'user'
                      ? 'ml-auto bg-[#FF9933] text-[#0B1F3A] font-semibold'
                      : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            <form onSubmit={handleSendSms} className="space-y-2 border-t border-slate-700 pt-2">
              <input
                type="text"
                value={smsVoterCode}
                onChange={(e) => setSmsVoterCode(e.target.value.toUpperCase())}
                aria-label="SMS Voter ID"
                placeholder="Voter ID (e.g. EMD1000031)"
                className="w-full min-h-[40px] px-3 rounded-xl bg-slate-800 text-white text-xs font-mono border border-slate-700"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={smsInput}
                  onChange={(e) => setSmsInput(e.target.value)}
                  aria-label="SMS command"
                  placeholder="VOTE 2"
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-slate-800 text-white text-sm font-mono border border-slate-700"
                />
                <Button type="submit" variant="saffron" size="sm" aria-label="Send simulated SMS">
                  <Send size={15} />
                </Button>
              </div>
            </form>
          </div>
        </Card>

        {/* (b) Assisted Voting Booth Mode */}
        <Card className="space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-[#0B1F3A] flex items-center gap-2">
                <Users size={18} /> Assisted Voting Booth Mode
              </h2>
              <Badge variant="navy">LARGE TEXT • 1 QUESTION / SCREEN</Badge>
            </div>

            {boothStep === 0 && (
              <div className="space-y-4 py-4">
                <p className="text-base font-medium text-slate-700">
                  Step 1 of 2: Enter or confirm Voter ID with booth volunteer assistance.
                </p>
                <input
                  type="text"
                  value={boothVoterCode}
                  onChange={(e) => setBoothVoterCode(e.target.value.toUpperCase())}
                  className="w-full min-h-[52px] px-4 rounded-xl border-2 border-slate-300 text-lg font-mono"
                  aria-label="Assisted booth voter ID"
                />
                <Button size="lg" className="w-full" onClick={() => setBoothStep(1)}>
                  Start Guided Ballot
                </Button>
              </div>
            )}

            {boothStep === 1 && candidates[boothIndex] && (
              <div className="space-y-4 py-2">
                <div className="text-sm font-bold text-[#FF9933] uppercase">
                  Candidate {boothIndex + 1} of {candidates.length}
                </div>

                <div className="p-6 rounded-2xl bg-slate-50 border-2 border-[#0B1F3A] text-center space-y-2">
                  <div className="text-5xl">{candidates[boothIndex].symbolEmoji}</div>
                  <div className="text-2xl font-extrabold text-[#0B1F3A]">{candidates[boothIndex].name}</div>
                  <div className="text-sm font-semibold text-slate-600">{candidates[boothIndex].party}</div>
                  <p className="text-base text-slate-700 pt-1">{candidates[boothIndex].manifesto}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={boothIndex === 0}
                    onClick={() => setBoothIndex((i) => Math.max(0, i - 1))}
                  >
                    Previous
                  </Button>
                  {boothIndex < candidates.length - 1 ? (
                    <Button variant="primary" size="lg" onClick={() => setBoothIndex((i) => i + 1)}>
                      Next Candidate
                    </Button>
                  ) : (
                    <Button variant="outline" size="lg" onClick={() => setBoothIndex(0)}>
                      Review from First
                    </Button>
                  )}
                </div>

                <Button
                  variant="success"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    setBoothSelectedId(candidates[boothIndex].id);
                    handleBoothCast();
                  }}
                >
                  <ShieldCheck size={20} /> Vote for {candidates[boothIndex].name}
                </Button>
              </div>
            )}

            {boothStep === 2 && boothReceipt && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 text-center">
                <CheckCircle2 size={36} className="text-[#138808] mx-auto" />
                <div className="text-xl font-extrabold text-[#0B1F3A]">Assisted Ballot Recorded!</div>
                <div className="text-xs font-mono bg-white p-2.5 rounded-xl border break-all">
                  Block #{boothReceipt.idx}: {boothReceipt.hash}
                </div>
                <div className="flex justify-center gap-3">
                  <Link to={`/audit?receipt=${encodeURIComponent(boothReceipt.hash)}`}>
                    <Button size="sm" variant="primary">Verify on Audit</Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => { setBoothStep(0); setBoothIndex(0); }}>
                    Next Voter
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* (c) Paper-ballot-at-booth info card */}
      <Card className="bg-slate-50 border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-[#0B1F3A] font-extrabold text-lg">
          <MapPin size={20} className="text-[#FF9933]" /> Paper Ballot at Physical Booth (Mandatory Fallback)
        </div>
        <p className="text-sm text-slate-700">
          Following Estonia&rsquo;s coercion-mitigation rule and high-stakes election safeguards, any voter who prefers offline voting — or who suspects coercion — may cast a <strong>physical paper ballot</strong> at an authorised campus booth. A physical paper ballot overrides any earlier online vote.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white p-3 rounded-xl border border-slate-200">
            <strong>Academic Block A — Room 104</strong>
            <div className="text-slate-500 mt-0.5">09:00 AM – 05:00 PM &bull; Wheelchair accessible</div>
          </div>
          <div className="bg-white p-3 rounded-xl border border-slate-200">
            <strong>Central Library Foyer</strong>
            <div className="text-slate-500 mt-0.5">09:00 AM – 05:00 PM &bull; Braille ballot available</div>
          </div>
          <div className="bg-white p-3 rounded-xl border border-slate-200">
            <strong>Hostel Common Hall</strong>
            <div className="text-slate-500 mt-0.5">09:00 AM – 05:00 PM &bull; Assisted volunteers</div>
          </div>
        </div>
        <AlertBanner variant="info">
          Note: In Supabase mode, SMS/Assisted routes require an authenticated voter session or booth operator login. In local demo mode, all channels record directly into the same SHA-256 ledger.
        </AlertBanner>
      </Card>
    </div>
  );
}
