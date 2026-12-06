import { BookOpen, Globe } from 'lucide-react';
import { AlertBanner, Badge, Card } from '../components/ui';

export default function InsightsPage() {
  const challenges = [
    {
      challenge: 'Cybersecurity & Tampering',
      solution: 'End-to-end RSA-OAEP encryption, rule-based anomaly detection, tamper-evident SHA-256 ledger, and responsible-disclosure bug bounties.',
      residual: 'Zero-day exploits or compromised voter endpoints can still alter choices before encryption.',
    },
    {
      challenge: 'Digital Divide',
      solution: 'Assisted voting booths, SMS/offline hybrid channels, WCAG AA interface, and digital literacy outreach.',
      residual: 'Rural connectivity and device ownership gaps remain substantial barriers in large-scale elections.',
    },
    {
      challenge: 'System Failure & Outages',
      solution: 'Redundant multi-region server nodes, automatic failover, pre-election load testing, and paper fallbacks.',
      residual: 'Software bugs in tallying or key-handling (e.g., Basel-Stadt 2026) can still disrupt counting.',
    },
    {
      challenge: 'Voter Coercion & Vote Buying',
      solution: 'Secret ballot privacy screen, re-vote window (only latest vote counts), and in-person paper override.',
      residual: 'Coercers at home can supervise the voter up to the end of the voting window.',
    },
    {
      challenge: 'Public Trust Deficit',
      solution: 'Open-source code, independent security audits, public ledger explorer, and cryptographic inclusion proofs.',
      residual: 'Very few voters actually verify receipts (only ~5.5% in Estonia 2023), limiting practical oversight.',
    },
  ];

  const caseStudies = [
    {
      country: 'Estonia (i-Voting)',
      badge: 'Operational since 2005',
      variant: 'green' as const,
      summary:
        'Operational national Internet voting since 2005. Slightly more than half of all votes were cast online in the 2023 parliamentary election, yet only ~5.5% of e-votes were verified by voters via the verification app.',
      lesson: 'Shows re-voting reduces coercion risk at scale, but voter verification rates remain low.',
    },
    {
      country: 'Switzerland (Swiss Post)',
      badge: 'Supervised Trials',
      variant: 'amber' as const,
      summary:
        'Supervised cantonal trials. Security flaws were uncovered in a 2019 public intrusion test; later in the March 2026 Basel-Stadt incident, 2,048 e-votes could not be decrypted due to key-handling problems.',
      lesson: 'Demonstrates why independent audits, key-backup discipline, and paper fallbacks are non-negotiable.',
    },
    {
      country: 'Helios Voting',
      badge: 'Open-Audit Research',
      variant: 'navy' as const,
      summary:
        'Open-audit web voting research system widely used in university president and academic society elections with Cast-or-Audit verification.',
      lesson: 'Best suited to low-coercion environments where voters are comfortable with digital receipts.',
    },
  ];

  const limitations = [
    'Compromised voter devices: malware on a voter’s phone or laptop can modify a choice before encryption.',
    'Coercion at home: unlike an isolated polling booth, remote voting cannot guarantee physical privacy.',
    'Low verification rates: even with E2E verifiability, most voters do not independently verify their receipts.',
    'Insider risk: privileged engineers or database admins could disrupt availability or leak metadata.',
    'Key management: lost or mishandled decryption key shares can render ballots permanently uncountable.',
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
          Challenges, Solutions &amp; Research
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          An objective academic assessment of where online voting works — and where critical risks remain.
        </p>
      </div>

      {/* 5 Challenges & Solutions Table */}
      <Card className="space-y-4">
        <h2 className="font-bold text-lg text-[#0B1F3A] flex items-center gap-2">
          <BookOpen size={18} /> 5 Core Challenges &amp; Mitigations
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="py-2.5 px-3">Challenge</th>
                <th className="py-2.5 px-3">Proposed Mitigation</th>
                <th className="py-2.5 px-3">Remaining Risk</th>
              </tr>
            </thead>
            <tbody>
              {challenges.map((c) => (
                <tr key={c.challenge} className="border-b border-slate-100 align-top">
                  <td className="py-3 px-3 font-bold text-[#0B1F3A]">{c.challenge}</td>
                  <td className="py-3 px-3 text-slate-700">{c.solution}</td>
                  <td className="py-3 px-3 text-amber-900 bg-amber-50/40">{c.residual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 3 Case Study Cards */}
      <section className="space-y-4">
        <h2 className="font-bold text-xl text-[#0B1F3A] flex items-center gap-2">
          <Globe size={20} /> Global Case Studies
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {caseStudies.map((cs) => (
            <Card key={cs.country} className="flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <Badge variant={cs.variant}>{cs.badge}</Badge>
                <h3 className="font-extrabold text-lg text-[#0B1F3A]">{cs.country}</h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{cs.summary}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <strong>Key Takeaway:</strong> {cs.lesson}
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Where online voting fits */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-emerald-200 bg-emerald-50/40 space-y-2">
          <Badge variant="green">LOW-STAKES FIT</Badge>
          <h3 className="font-extrabold text-lg text-[#0B1F3A]">Where Online Voting Fits Today</h3>
          <p className="text-sm text-slate-700">
            Well-suited for <strong>student council elections, housing societies, corporate board votes, and non-binding polls</strong>, where coercion incentives are low and voter convenience brings immediate participation gains.
          </p>
        </Card>

        <Card className="border-amber-200 bg-amber-50/40 space-y-2">
          <Badge variant="amber">HIGH-STAKES CAUTION</Badge>
          <h3 className="font-extrabold text-lg text-[#0B1F3A]">High-Stakes Public Elections</h3>
          <p className="text-sm text-slate-700">
            Parliamentary and state elections require <strong>strong end-to-end verifiability, independent public audits, long-running small-scale pilots, and a mandatory paper/in-person backup</strong>.
          </p>
        </Card>
      </div>

      {/* Known limitations box */}
      <AlertBanner variant="warning" title="Known Limitations of Online Voting Systems">
        <ul className="list-disc pl-5 mt-2 space-y-1.5 text-xs sm:text-sm">
          {limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </AlertBanner>
    </div>
  );
}
