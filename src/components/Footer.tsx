import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { votingService } from '../services';
import { useApp } from '../context/useApp';

export function Footer() {
  const { addToast, refreshElection, refreshVoterSession } = useApp();
  const [resetting, setResetting] = useState(false);

  async function handleResetDemo() {
    if (!window.confirm('Reset all demo data (60 voters, 30 seeded votes, tamper backups, alerts)?')) return;
    setResetting(true);
    try {
      await votingService.resetDemoData();
      await Promise.all([refreshElection(), refreshVoterSession()]);
      addToast('Demo data reset', 'Fresh 60 voters and 30 sealed ledger votes restored.', 'success');
    } catch (err) {
      addToast('Reset failed', (err as Error).message, 'error');
    } finally {
      setResetting(false);
    }
  }

  return (
    <footer className="bg-[#0B1F3A] text-slate-300 mt-14 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-white font-bold text-base">
              E-Matdaan • &ldquo;The Future of Democracy: Online Voting Systems&rdquo;
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Transdisciplinary Project (TDP) &bull; Supervisor: <strong className="text-white">Dr. Pawan Bhambu</strong>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Team: Ankit Rahi, Nagesh Vijay Sargar, Rishabh Kumar, Tanishika Pal, Ayushi Kumari
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Link to="/audit" className="hover:text-white underline underline-offset-4 min-h-[44px] inline-flex items-center">
              Public Audit
            </Link>
            <Link to="/architecture" className="hover:text-white underline underline-offset-4 min-h-[44px] inline-flex items-center">
              Architecture
            </Link>
            <Link to="/insights" className="hover:text-white underline underline-offset-4 min-h-[44px] inline-flex items-center">
              Research &amp; Limitations
            </Link>
            <Link to="/setup" className="text-slate-400 hover:text-white min-h-[44px] inline-flex items-center">
              Setup
            </Link>
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Uses a SHA-256 <strong className="text-slate-200">tamper-evident ledger</strong> and RSA-OAEP 2048 ballot encryption. Identity checks (Aadhaar, DigiLocker, OTP, biometrics, face) are simulated.
          </span>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="text-slate-400 hover:text-[#FF9933] inline-flex items-center gap-1 min-h-[44px] px-2 cursor-pointer"
            title="Reset demo data"
          >
            <RotateCcw size={12} />
            <span>{resetting ? 'Resetting…' : 'Reset demo data'}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
