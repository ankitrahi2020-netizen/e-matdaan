import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Database, Loader2 } from 'lucide-react';
import { useApp } from '../context/useApp';
import { isSupabaseConfigured, votingService } from '../services';
import { AlertBanner, Badge, Button, Card } from '../components/ui';

export default function SetupPage() {
  const { refreshElection, addToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ electionId: string; seededVoters: number; seededVotes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSeed() {
    setLoading(true);
    setError(null);
    try {
      const res = await votingService.initializeDemoData();
      await refreshElection();
      setResult(res);
      addToast('Demo data initialized', `${res.seededVoters} voters & ${res.seededVotes} sealed votes seeded.`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12 space-y-6">
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-[#0B1F3A] flex items-center gap-2">
            <Database size={22} /> Demo Data Initialization
          </h1>
          <Badge variant={isSupabaseConfigured ? 'green' : 'navy'}>
            {isSupabaseConfigured ? 'Supabase Mode' : 'LocalStorage Mode'}
          </Badge>
        </div>

        <p className="text-sm text-slate-600">
          Creates <strong>Student Council Election 2026</strong>, 4 candidates + NOTA, an RSA-OAEP 2048 key pair, genesis block #0, 60 electoral roll entries (<code>EMD1000001</code>–<code>EMD1000060</code>), 30 pre-cast encrypted ballots, admin &amp; trustee demo accounts, and 5 pre-linked demo voters.
        </p>

        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        {result && (
          <AlertBanner variant="success" title="Initialization Complete">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} />
              <span>
                Seeded <strong>{result.seededVoters}</strong> voters and <strong>{result.seededVotes}</strong> sealed votes.
              </span>
            </div>
          </AlertBanner>
        )}

        <Button onClick={handleSeed} disabled={loading} variant="saffron" size="lg" className="w-full">
          {loading ? <><Loader2 size={18} className="animate-spin" /> Initializing…</> : 'Initialise demo data'}
        </Button>

        <div className="flex justify-center gap-4 text-xs pt-2">
          <Link to="/" className="underline font-semibold text-[#0B1F3A]">Go to Home</Link>
          <Link to="/audit" className="underline font-semibold text-[#0B1F3A]">Go to Public Audit</Link>
          <Link to="/admin/login" className="underline font-semibold text-[#0B1F3A]">Go to Admin</Link>
        </div>
      </Card>
    </div>
  );
}
