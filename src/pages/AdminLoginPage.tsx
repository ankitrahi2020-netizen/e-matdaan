import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/useApp';
import { votingService } from '../services';
import { AlertBanner, Button, Card } from '../components/ui';

export default function AdminLoginPage() {
  const { adminSession, refreshAdminSession, addToast } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@ematdaan.demo');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (adminSession) navigate('/admin', { replace: true });
  }, [adminSession, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await votingService.loginAdmin(email, password);
      await refreshAdminSession();
      addToast('Signed in', `Welcome, ${res.email} (${res.role})`, 'success');
      navigate('/admin');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12 space-y-6">
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#0B1F3A] text-[#FF9933] flex items-center justify-center mx-auto mb-3">
          <ShieldCheck size={28} />
        </div>
        <h1 className="text-2xl font-extrabold text-[#0B1F3A]">Admin &amp; Trustee Portal</h1>
        <p className="text-sm text-slate-600 mt-1">Sign in to manage elections, threat alerts, and certifications.</p>
      </div>

      <AlertBanner variant="info" title="Demo Credentials">
        <div>
          <strong>Admin:</strong> <code>admin@ematdaan.demo</code> / <code>Admin@123</code>
        </div>
        <div className="text-xs mt-1">
          <strong>Trustees:</strong> <code>trustee1@ematdaan.demo</code> (or 2, 3) / <code>Trustee@123</code>
        </div>
      </AlertBanner>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-sm font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="admin-pass" className="block text-sm font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin@123"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            <Lock size={16} /> {loading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
