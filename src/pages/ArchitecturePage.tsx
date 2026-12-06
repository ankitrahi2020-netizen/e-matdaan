import { useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, Database, KeyRound, Layout, Lock, Server } from 'lucide-react';
import { Badge, Card } from '../components/ui';

interface LayerItem {
  id: string;
  name: string;
  subtitle: string;
  icon: typeof Layout;
  status: 'Implemented' | 'Mixed (Implemented + Simulated)' | 'Simulated';
  prototypeDetails: string[];
  productionDetails: string[];
}

const LAYERS: LayerItem[] = [
  {
    id: 'ui',
    name: '1. User Interface Layer',
    subtitle: 'Responsive web + mobile',
    icon: Layout,
    status: 'Implemented',
    prototypeDetails: [
      'React + TypeScript + Tailwind CSS with 44px WCAG AA touch targets.',
      'English / हिन्दी dictionary, A-/A/A+ text scaling, high-contrast & reduce-motion.',
      'Privacy screen blur-and-peek mode and SpeechSynthesis Read Aloud on /ballot.',
    ],
    productionDetails: [
      'CDN-hosted static assets with Subresource Integrity (SRI) hashes.',
      'Native accessible mobile apps + kiosk OS lock-down at assisted booths.',
      'Support for 22 scheduled Indian languages and screen-reader certification.',
    ],
  },
  {
    id: 'auth',
    name: '2. Authentication Layer',
    subtitle: 'Identity verification & MFA',
    icon: KeyRound,
    status: 'Mixed (Implemented + Simulated)',
    prototypeDetails: [
      'Real 6-digit OTP challenge with 3-attempt 30-second lockout & rate limiting.',
      'Simulated Aadhaar last-4 hash check, DigiLocker fetch, fingerprint, and face liveness.',
      'In Supabase mode: real JWT Auth + server-side role & OTP verification.',
    ],
    productionDetails: [
      'UIDAI Aadhaar eKYC / VID APIs inside regulated enclave + offline EPIC checks.',
      'FIDO2/WebAuthn hardware passkeys & certified STQC liveness detection.',
      'Strict separation of identity provider from ballot-box service (blind tokens).',
    ],
  },
  {
    id: 'engine',
    name: '3. Core Voting Engine',
    subtitle: 'Processing & validation',
    icon: Cpu,
    status: 'Implemented',
    prototypeDetails: [
      'Enforces electoral roll membership, election open/close window, and max cast cap.',
      'Supports Estonia-style re-voting: newer cast marks earlier block as superseded.',
      'Supports web, SMS simulator, and assisted booth channels uniformly.',
    ],
    productionDetails: [
      'Stateless horizontally scaled microservices behind mutual TLS.',
      'Blind-signature issuance so the ballot-receiving engine cannot link voter to ballot.',
      'Automated paper-ballot override reconciliation at polling close.',
    ],
  },
  {
    id: 'crypto',
    name: '4. Encryption & Ledger',
    subtitle: 'End-to-end encryption + tamper-evident ledger',
    icon: Lock,
    status: 'Mixed (Implemented + Simulated)',
    prototypeDetails: [
      'Real Web Crypto RSA-OAEP 2048 encryption in browser before transmission.',
      'Real SHA-256 hash chain verified independently on /audit.',
      'Threshold trustee decryption is simulated (2-of-3 approvals unlock tally).',
    ],
    productionDetails: [
      'Exponential ElGamal / homomorphic tallying + Zero-Knowledge Proofs of validity.',
      'Decryption key split via Shamir Secret Sharing across independent trustees & HSMs.',
      'Verifiable Mix-Net shuffling so no single node knows input-to-output mapping.',
    ],
  },
  {
    id: 'db',
    name: '5. Secure Distributed DB',
    subtitle: 'Redundant & failsafe storage',
    icon: Database,
    status: 'Mixed (Implemented + Simulated)',
    prototypeDetails: [
      'PostgreSQL with Row Level Security (RLS) & FOR UPDATE row locking (Supabase) or localStorage.',
      'Append-only ballot_blocks trigger blocking DELETE and unauthorized UPDATE.',
      'Simulated 3-node failover demonstration in Admin Threat Monitor.',
    ],
    productionDetails: [
      'Multi-region active-active replication across geographically isolated data centers.',
      'Write-once immutable audit logs replicated to independent external observers.',
      'Automated DDoS scrubbing, WAF, and hardware security modules (FIPS 140-3).',
    ],
  },
  {
    id: 'audit',
    name: '6. Result & Audit Dashboard',
    subtitle: 'Verification, tally & monitoring',
    icon: Server,
    status: 'Implemented',
    prototypeDetails: [
      'Live Results page with Recharts visualizations & trustee certification gating.',
      'Public Audit portal verifying every SHA-256 link & receipt inclusion.',
      'Admin Threat Monitor logging failed OTPs, vote bursts, and post-close attempts.',
    ],
    productionDetails: [
      'Public bulletin board mirrored by universities, media, and political parties.',
      'Statistical Risk-Limiting Audits (RLA) comparing digital totals with paper backups.',
      'Formal verification of tally proofs published for independent third-party checkers.',
    ],
  },
];

export default function ArchitecturePage() {
  const [openId, setOpenId] = useState<string>('crypto');

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">6-Layer System Architecture</h1>
        <p className="text-sm text-slate-600 mt-1">
          Click any layer to compare what is implemented/simulated in this academic prototype versus a real-world national deployment.
        </p>
      </div>

      <div className="space-y-3">
        {LAYERS.map((layer) => {
          const Icon = layer.icon;
          const expanded = openId === layer.id;
          return (
            <Card key={layer.id} className={`p-0 overflow-hidden transition-all ${expanded ? 'ring-2 ring-[#0B1F3A]' : ''}`}>
              <button
                type="button"
                onClick={() => setOpenId(expanded ? '' : layer.id)}
                aria-expanded={expanded}
                className="w-full min-h-[64px] p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#0B1F3A] text-[#FF9933] flex items-center justify-center shrink-0">
                    <Icon size={20} />
                  </div>
                  <div>
                    <div className="font-extrabold text-[#0B1F3A] text-base">{layer.name}</div>
                    <div className="text-xs text-slate-500">{layer.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={layer.status === 'Implemented' ? 'green' : 'purple'}>
                    {layer.status === 'Implemented' ? 'IMPLEMENTED' : 'PROTOTYPE / SIMULATED'}
                  </Badge>
                  {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </div>
              </button>

              {expanded && (
                <div className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm text-[#0B1F3A]">In this prototype</h2>
                      <Badge variant={layer.status === 'Implemented' ? 'green' : 'amber'}>
                        {layer.status}
                      </Badge>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                      {layer.prototypeDetails.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm text-[#0B1F3A]">In a real deployment</h2>
                      <Badge variant="navy">PRODUCTION TARGET</Badge>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                      {layer.productionDetails.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
