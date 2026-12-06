import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, KeyRound, Loader2, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { isSupabaseConfigured, votingService } from '../services';
import type { DemoVoterHint } from '../types/voting';
import { AlertBanner, Button, Card, SimulatedBadge, Stepper } from '../components/ui';

export default function LoginPage() {
  const { language, addToast, refreshVoterSession } = useApp();
  const t = useTranslations(language);
  const navigate = useNavigate();

  const [step, setStep] = useState(0); // 0=Voter ID, 1=OTP, 2=Face verification
  const [voterCode, setVoterCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Voter@123');
  const [otpInput, setOtpInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  const [faceScanning, setFaceScanning] = useState(false);
  const [faceDone, setFaceDone] = useState(false);

  const [showHints, setShowHints] = useState(false);
  const [demoHints, setDemoHints] = useState<DemoVoterHint[]>([]);

  useEffect(() => {
    votingService.getDemoVoterHints().then((hints) => {
      setDemoHints(hints.slice(0, 5));
    });
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await votingService.requestOtp(
        voterCode,
        isSupabaseConfigured ? { email: email || `${voterCode.trim().toLowerCase()}@ematdaan.demo`, password } : undefined
      );
      if (res.demoCode) {
        addToast('Demo OTP (simulated SMS)', `Your 6-digit OTP is: ${res.demoCode}`, 'info');
      } else {
        addToast('OTP Requested', 'Enter the 6-digit verification code.', 'info');
      }
      setStep(1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setError(null);
    setLoading(true);
    try {
      await votingService.verifyOtp(voterCode, otpInput);
      await refreshVoterSession();
      addToast('OTP verified', 'Proceeding to simulated face verification.', 'success');
      setStep(2);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (msg.toLowerCase().includes('locked')) {
        setLockSeconds(30);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleFaceScan() {
    setFaceScanning(true);
    setTimeout(() => {
      setFaceScanning(false);
      setFaceDone(true);
      addToast('Identity verified', 'You may now cast or update your ballot.', 'success');
      setTimeout(() => navigate('/ballot'), 600);
    }, 2000);
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">{t.login.title}</h1>
        <p className="text-sm text-slate-600 mt-1">{t.login.subtitle}</p>
      </div>

      <Stepper steps={[t.login.step1, t.login.step2, t.login.step3]} currentIndex={step} />

      {/* Quick demo registered voters */}
      <Card className="bg-slate-50 border-slate-200 p-4">
        <button
          type="button"
          onClick={() => setShowHints((s) => !s)}
          aria-expanded={showHints}
          className="w-full min-h-[44px] flex items-center justify-between text-left font-semibold text-sm text-[#0B1F3A] cursor-pointer"
        >
          <span>🪪 Registered Demo Voters (Ready to Log In)</span>
          {showHints ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {showHints && (
          <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
            <p className="text-xs text-slate-600">
              Click a pre-registered demo voter below (or <Link to="/register" className="underline font-semibold text-[#0B1F3A]">register a new one</Link>).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoHints.map((h) => (
                <button
                  key={h.voterCode}
                  type="button"
                  onClick={() => {
                    setVoterCode(h.voterCode);
                    setEmail(h.email);
                    setPassword(h.password);
                    setError(null);
                  }}
                  className="min-h-[44px] text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF9933] text-xs cursor-pointer"
                >
                  <div className="font-mono font-bold text-[#0B1F3A]">{h.voterCode}</div>
                  <div className="text-slate-600">{h.fullName}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {error && (
        <AlertBanner variant="error" title="Authentication Error">
          {error}
        </AlertBanner>
      )}

      {lockSeconds > 0 && (
        <AlertBanner variant="warning" title="Temporary Security Lockout">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} />
            <span>Too many wrong OTP attempts. Try again in <strong>{lockSeconds}s</strong>.</span>
          </div>
        </AlertBanner>
      )}

      {/* Step 1: Voter ID */}
      {step === 0 && (
        <Card>
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-[#0B1F3A]">Factor 1: Registered Voter ID</h2>
              <SimulatedBadge label="SMS SIMULATED" />
            </div>

            <div>
              <label htmlFor="login-voter-id" className="block text-sm font-semibold text-slate-700 mb-1">
                Voter ID *
              </label>
              <input
                id="login-voter-id"
                type="text"
                required
                value={voterCode}
                onChange={(e) => setVoterCode(e.target.value.toUpperCase())}
                placeholder="e.g. EMD1000031"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono text-sm"
              />
            </div>

            {isSupabaseConfigured && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voter1@ematdaan.demo"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="login-pass" className="block text-sm font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    id="login-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? <><Loader2 size={16} className="animate-spin" /> Generating OTP…</> : <><KeyRound size={16} /> {t.login.sendOtp}</>}
            </Button>

            <p className="text-xs text-center text-slate-500">
              Not registered yet? <Link to="/register" className="text-[#0B1F3A] font-semibold underline">Register here</Link>
            </p>
          </form>
        </Card>
      )}

      {/* Step 2: OTP */}
      {step === 1 && (
        <Card>
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-[#0B1F3A]">Factor 2: One-Time Password</h2>
              <SimulatedBadge label="DEMO OTP" />
            </div>

            <p className="text-xs text-slate-600">{t.login.lockedMsg}</p>

            <div>
              <label htmlFor="otp-code" className="block text-sm font-semibold text-slate-700 mb-1">
                {t.login.otpLabel} *
              </label>
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 text-center text-2xl font-mono tracking-[0.4em]"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button type="button" variant="outline" onClick={() => setStep(0)} className="sm:w-1/3">
                {t.common.back}
              </Button>
              <Button type="submit" disabled={loading || lockSeconds > 0} className="flex-1">
                {loading ? <><Loader2 size={16} className="animate-spin" /> Verifying…</> : t.login.verifyOtp}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Step 3: Simulated Face Verification */}
      {step === 2 && (
        <Card className="space-y-4 text-center">
          <div className="flex items-center justify-between text-left">
            <h2 className="font-bold text-lg text-[#0B1F3A]">Factor 3: Face Verification</h2>
            <SimulatedBadge />
          </div>

          <div className="relative mx-auto w-64 h-64 rounded-2xl bg-slate-900 text-white flex flex-col items-center justify-center overflow-hidden border-4 border-[#0B1F3A]">
            <div
              className={`w-36 h-44 rounded-[50%] border-2 border-dashed flex items-center justify-center transition-colors ${
                faceDone ? 'border-[#138808] bg-[#138808]/15' : faceScanning ? 'border-[#FF9933]' : 'border-slate-400'
              }`}
            >
              {faceDone ? (
                <CheckCircle2 size={48} className="text-[#138808]" />
              ) : (
                <Camera size={40} className={faceScanning ? 'text-[#FF9933] animate-pulse' : 'text-slate-300'} />
              )}
            </div>

            {faceScanning && (
              <div className="absolute inset-x-4 top-0 h-1 bg-[#FF9933] shadow-[0_0_12px_#FF9933] animate-bounce" />
            )}

            <span className="mt-3 text-xs text-slate-300">
              {faceScanning ? 'Scanning liveness (2s)…' : faceDone ? 'Face matched (simulated)' : 'Position face inside frame'}
            </span>
          </div>

          <Button onClick={handleFaceScan} disabled={faceScanning || faceDone} variant="success" className="w-full">
            {faceScanning ? <><Loader2 size={16} className="animate-spin" /> Verifying…</> : t.login.faceBtn}
          </Button>
        </Card>
      )}
    </div>
  );
}
