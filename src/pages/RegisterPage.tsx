import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronUp, FileCheck2, Fingerprint, Loader2, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { isSupabaseConfigured, votingService } from '../services';
import type { DemoVoterHint } from '../types/voting';
import { AlertBanner, Button, Card, SimulatedBadge, Stepper } from '../components/ui';

export default function RegisterPage() {
  const { language, addToast } = useApp();
  const t = useTranslations(language);

  const [step, setStep] = useState(0); // 0=ID, 1=DigiLocker, 2=Biometric, 3=Success
  const [voterCode, setVoterCode] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Voter@123');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [digiLoaded, setDigiLoaded] = useState(false);
  const [bioScanning, setBioScanning] = useState(false);
  const [bioDone, setBioDone] = useState(false);

  const [showDemo, setShowDemo] = useState(false);
  const [demoHints, setDemoHints] = useState<DemoVoterHint[]>([]);

  useEffect(() => {
    votingService.getDemoVoterHints().then((hints) => {
      // Prefer unregistered voters EMD1000036..40 in local mode, or all unvoted hints
      const filtered = hints.filter((h) => h.voterCode >= 'EMD1000036').slice(0, 5);
      setDemoHints(filtered.length > 0 ? filtered : hints.slice(0, 5));
    });
  }, []);

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await votingService.checkElectoralRoll(voterCode, aadhaarLast4);
      setFullName(res.fullName);
      setStep(1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function handleFetchDigiLocker() {
    setLoading(true);
    setError(null);
    setTimeout(() => {
      setLoading(false);
      setDigiLoaded(true);
      addToast('DigiLocker verified (simulated)', 'Electoral & identity attributes matched.', 'success');
    }, 2000);
  }

  async function handleBiometricEnrol() {
    setBioScanning(true);
    setError(null);
    setTimeout(async () => {
      try {
        const res = await votingService.completeRegistration({
          voterCode,
          aadhaarLast4,
          email: email || `${voterCode.trim().toLowerCase()}@ematdaan.demo`,
          password,
        });
        setFullName(res.fullName);
        setBioScanning(false);
        setBioDone(true);
        addToast('Biometric enrolment complete', `Voter ${res.voterCode} activated.`, 'success');
        setTimeout(() => setStep(3), 500);
      } catch (err) {
        setBioScanning(false);
        setError((err as Error).message);
      }
    }, 2000);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">{t.register.title}</h1>
        <p className="text-sm text-slate-600 mt-1">{t.register.subtitle}</p>
      </div>

      <Stepper
        steps={[t.register.step1, t.register.step2, t.register.step3, t.register.step4]}
        currentIndex={step}
      />

      {/* Collapsible Demo Credentials Box */}
      <Card className="bg-slate-50 border-slate-200 p-4">
        <button
          type="button"
          onClick={() => setShowDemo((s) => !s)}
          aria-expanded={showDemo}
          className="w-full min-h-[44px] flex items-center justify-between text-left font-semibold text-sm text-[#0B1F3A] cursor-pointer"
        >
          <span>🪪 {t.register.demoHintTitle}</span>
          {showDemo ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showDemo && (
          <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
            <p className="text-xs text-slate-600">
              Click any row to autofill. Aadhaar last 4 matches the last 4 digits of the Voter ID in demo mode.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoHints.map((h) => (
                <button
                  key={h.voterCode}
                  type="button"
                  onClick={() => {
                    setVoterCode(h.voterCode);
                    setAadhaarLast4(h.aadhaarLast4);
                    setEmail(h.email);
                    setError(null);
                  }}
                  className="min-h-[44px] text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF9933] text-xs cursor-pointer"
                >
                  <div className="font-mono font-bold text-[#0B1F3A]">{h.voterCode}</div>
                  <div className="text-slate-600">
                    {h.fullName} &bull; Last 4: <strong>{h.aadhaarLast4}</strong>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {error && (
        <AlertBanner variant="error" title="Registration Check Failed">
          {error}
        </AlertBanner>
      )}

      {/* Step 1: Voter ID + Aadhaar last 4 */}
      {step === 0 && (
        <Card>
          <form onSubmit={handleStep1Submit} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-[#0B1F3A]">Step 1: Electoral Roll &amp; Aadhaar Check</h2>
              <SimulatedBadge />
            </div>

            <div>
              <label htmlFor="reg-voter-id" className="block text-sm font-semibold text-slate-700 mb-1">
                {t.register.voterIdLabel} *
              </label>
              <input
                id="reg-voter-id"
                type="text"
                required
                value={voterCode}
                onChange={(e) => setVoterCode(e.target.value.toUpperCase())}
                placeholder="e.g. EMD1000036"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="reg-aadhaar" className="block text-sm font-semibold text-slate-700 mb-1">
                {t.register.aadhaarLabel} *
              </label>
              <input
                id="reg-aadhaar"
                type="text"
                required
                maxLength={4}
                pattern="\d{4}"
                value={aadhaarLast4}
                onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 0036"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">
                Never enter a real Aadhaar number. Only a SHA-256 hash of the demo digits is checked.
              </p>
            </div>

            {isSupabaseConfigured && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-700 mb-1">
                    Account Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-sm font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? <><Loader2 size={16} className="animate-spin" /> Checking roll…</> : t.register.verifyRollBtn}
            </Button>
          </form>
        </Card>
      )}

      {/* Step 2: DigiLocker */}
      {step === 1 && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#0B1F3A]">Step 2: DigiLocker Verification</h2>
            <SimulatedBadge />
          </div>
          <p className="text-sm text-slate-600">
            Electoral roll matched for <strong>{fullName}</strong> (<span className="font-mono">{voterCode}</span>). Fetch simulated student &amp; identity documents from DigiLocker.
          </p>

          {!digiLoaded ? (
            <Button onClick={handleFetchDigiLocker} disabled={loading} variant="saffron" className="w-full">
              {loading ? (
                <><Loader2 size={18} className="animate-spin" /> Contacting DigiLocker (simulated)…</>
              ) : (
                <><FileCheck2 size={18} /> {t.register.digilockerBtn}</>
              )}
            </Button>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm text-emerald-950">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={16} className="text-[#138808]" /> Electoral Photo ID Card (EPIC) — Verified
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={16} className="text-[#138808]" /> Student Enrolment Record 2026 — Verified
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={16} className="text-[#138808]" /> Aadhaar Tokenized Check — Verified (Simulated)
                </div>
              </div>
              <Button onClick={() => setStep(2)} className="w-full">
                Continue to Biometric Enrolment
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Step 3: Biometric enrolment */}
      {step === 2 && (
        <Card className="space-y-5 text-center">
          <div className="flex items-center justify-between text-left">
            <h2 className="font-bold text-lg text-[#0B1F3A]">Step 3: Biometric Enrolment</h2>
            <SimulatedBadge />
          </div>

          <div className="py-6 flex flex-col items-center">
            <div
              className={`w-28 h-28 rounded-full flex items-center justify-center border-4 transition-all ${
                bioScanning
                  ? 'border-[#FF9933] bg-orange-50 animate-pulse'
                  : bioDone
                  ? 'border-[#138808] bg-emerald-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <Fingerprint
                size={52}
                className={bioScanning ? 'text-[#FF9933]' : bioDone ? 'text-[#138808]' : 'text-[#0B1F3A]'}
              />
            </div>
            <p className="text-sm text-slate-600 mt-4 max-w-sm">
              {bioScanning
                ? 'Scanning fingerprint ridge template (simulated — no biometric data stored)…'
                : bioDone
                ? 'Fingerprint enrolment complete!'
                : 'Simulate registering your device biometric passkey for 3-factor voter login.'}
            </p>
          </div>

          <Button onClick={handleBiometricEnrol} disabled={bioScanning || bioDone} className="w-full">
            {bioScanning ? <><Loader2 size={16} className="animate-spin" /> Enrolling…</> : t.register.biometricBtn}
          </Button>
        </Card>
      )}

      {/* Step 4: Success */}
      {step === 3 && (
        <Card className="text-center space-y-4 py-8">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-[#138808] flex items-center justify-center mx-auto">
            <ShieldCheck size={34} />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0B1F3A]">Registration Complete!</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            <strong>{fullName}</strong> (<span className="font-mono">{voterCode}</span>) is now registered on the electoral roll and ready to cast a ballot.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link to="/login">
              <Button variant="success" size="lg">{t.register.goToLogin}</Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
