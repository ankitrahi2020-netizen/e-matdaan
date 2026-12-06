import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, RefreshCw, Search, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { isSupabaseConfigured, supabase, votingService } from '../services';
import { shortenHex, verifyLedgerChain } from '../utils/crypto';
import type { BallotBlock, ChainVerificationResult } from '../types/voting';
import { AlertBanner, Badge, Button, Card, EmptyState, InfoTooltip, SkeletonCard } from '../components/ui';

const PAGE_SIZE = 10;

export default function AuditPage() {
  const { language, election } = useApp();
  const t = useTranslations(language);
  const [searchParams] = useSearchParams();

  const [blocks, setBlocks] = useState<BallotBlock[]>([]);
  const [chainStatus, setChainStatus] = useState<ChainVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyProgress, setVerifyProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [receiptQuery, setReceiptQuery] = useState(searchParams.get('receipt') || '');
  const [foundBlock, setFoundBlock] = useState<BallotBlock | null>(null);
  const [receiptChecked, setReceiptChecked] = useState(false);

  const [selectedBlock, setSelectedBlock] = useState<BallotBlock | null>(null);
  const [page, setPage] = useState(1);

  const loadAndVerify = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const elec = election ?? (await votingService.getElection());
      const list = await votingService.getLedgerBlocks(elec.id);
      setBlocks(list);
      const res = await verifyLedgerChain(list);
      setChainStatus(res);

      const initialReceipt = searchParams.get('receipt');
      if (initialReceipt) {
        const match = list.find((b) => b.hash.toLowerCase() === initialReceipt.trim().toLowerCase()) ?? null;
        setFoundBlock(match);
        setReceiptChecked(true);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [election, searchParams]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const elec = election ?? (await votingService.getElection());
        const list = await votingService.getLedgerBlocks(elec.id);
        const res = await verifyLedgerChain(list);
        if (!active) return;
        setBlocks(list);
        setChainStatus(res);
        setError(null);

        const initialReceipt = searchParams.get('receipt');
        if (initialReceipt) {
          const match = list.find((b) => b.hash.toLowerCase() === initialReceipt.trim().toLowerCase()) ?? null;
          setFoundBlock(match);
          setReceiptChecked(true);
        }
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [election, searchParams]);

  // Optional Realtime subscription in Supabase mode
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !election?.id) return;
    const sb = supabase;
    const channel = sb
      .channel('public-audit-blocks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ballot_blocks' }, () => {
        void loadAndVerify();
      })
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [election?.id, loadAndVerify]);

  async function handleReverifyNow() {
    setVerifying(true);
    setVerifyProgress(0);
    try {
      const elec = election ?? (await votingService.getElection());
      const fresh = await votingService.getLedgerBlocks(elec.id);
      setBlocks(fresh);
      const res = await verifyLedgerChain(fresh, (done, total) => {
        setVerifyProgress(Math.round((done / Math.max(1, total)) * 100));
      });
      await new Promise((r) => setTimeout(r, 350));
      setVerifyProgress(100);
      setChainStatus(res);
    } finally {
      setVerifying(false);
    }
  }

  async function handleSearchReceipt(e: React.FormEvent) {
    e.preventDefault();
    const q = receiptQuery.trim();
    if (!q) return;
    const match = await votingService.findBlockByReceipt(q);
    setFoundBlock(match);
    setReceiptChecked(true);
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(blocks, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ematdaan-tamper-evident-ledger.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(blocks.length / PAGE_SIZE));
  const paginated = blocks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">{t.audit.title}</h1>
          <div className="text-sm text-slate-600 mt-1 flex flex-wrap items-center gap-2">
            <span>Publicly verifiable SHA-256 chain.</span>
            <InfoTooltip
              label="Tamper-evident, not tamper-proof"
              text="A tamper-evident ledger shows mathematically when any recorded block is altered; it cannot prove that a voter's phone was free of malware or that the ballot was cast as intended."
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportJson} disabled={blocks.length === 0}>
            <Download size={15} /> {t.audit.exportJson}
          </Button>
          <Button variant="primary" size="sm" onClick={handleReverifyNow} disabled={verifying}>
            <RefreshCw size={15} className={verifying ? 'animate-spin' : ''} /> {t.audit.reverify}
          </Button>
        </div>
      </div>

      {error && (
        <AlertBanner variant="error" title="Audit Load Error">
          {error}{' '}
          <button onClick={loadAndVerify} className="underline font-bold ml-2 cursor-pointer">
            {t.common.retry}
          </button>
        </AlertBanner>
      )}

      {/* Chain verification progress + status banner */}
      {verifying && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex justify-between text-xs font-semibold text-[#0B1F3A] mb-1.5">
            <span>Recomputing SHA-256 hashes across {blocks.length} blocks…</span>
            <span>{verifyProgress}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#138808] transition-all" style={{ width: `${verifyProgress}%` }} />
          </div>
        </div>
      )}

      {chainStatus && (
        <div
          role="status"
          className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
            chainStatus.valid
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-red-50 border-red-300 text-red-950'
          }`}
        >
          <div className="flex items-center gap-3">
            {chainStatus.valid ? (
              <CheckCircle2 size={24} className="text-[#138808] shrink-0" />
            ) : (
              <ShieldAlert size={24} className="text-red-700 shrink-0" />
            )}
            <div>
              <div className="font-extrabold text-base">
                {chainStatus.valid
                  ? `${t.audit.verified} – ${chainStatus.totalBlocks} blocks consistent`
                  : `${t.audit.broken} #${chainStatus.brokenAtIdx}`}
              </div>
              <div className="text-xs mt-0.5">
                {chainStatus.valid
                  ? 'Every block hash matches SHA-256(idx|ts_ms|pseudonym|ciphertext|prev_hash) and all links are intact.'
                  : chainStatus.reason}
              </div>
            </div>
          </div>
          <Badge variant={chainStatus.valid ? 'green' : 'red'}>
            {chainStatus.valid ? 'INTACT' : 'BROKEN'}
          </Badge>
        </div>
      )}

      {/* Verify my receipt */}
      <Card className="space-y-4">
        <h2 className="font-bold text-lg text-[#0B1F3A]">{t.audit.verifyInputLabel}</h2>
        <form onSubmit={handleSearchReceipt} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={receiptQuery}
            onChange={(e) => setReceiptQuery(e.target.value)}
            placeholder="Paste 64-char receipt hash (block hash)…"
            aria-label="Receipt hash"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono text-xs sm:text-sm"
          />
          <Button type="submit" variant="saffron">
            <Search size={16} /> Verify Inclusion
          </Button>
        </form>

        {receiptChecked && (
          foundBlock ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm text-emerald-950">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <CheckCircle2 size={16} className="text-[#138808]" />
                <span>Inclusion Proof Confirmed — Block #{foundBlock.idx}</span>
                <Badge variant={foundBlock.status === 'active' ? 'green' : 'amber'}>
                  {foundBlock.status.toUpperCase()}
                </Badge>
              </div>
              <div className="font-mono text-xs space-y-1 bg-white p-3 rounded-xl border border-emerald-200 break-all">
                <div><strong>Hash:</strong> {foundBlock.hash}</div>
                <div><strong>Prev Hash:</strong> {foundBlock.prevHash}</div>
                <div><strong>Timestamp:</strong> {new Date(foundBlock.tsMs).toLocaleString()}</div>
              </div>
              <p className="text-xs font-medium">
                Your ballot is recorded in the ledger as cast. For ballot secrecy this page cannot show what you voted for.
              </p>
            </div>
          ) : (
            <AlertBanner variant="warning" title="Receipt Not Found">
              No block in the tamper-evident ledger matched that hash.
            </AlertBanner>
          )
        )}
      </Card>

      {/* Ledger Explorer */}
      {loading ? (
        <SkeletonCard />
      ) : blocks.length === 0 ? (
        <EmptyState
          icon={<Search size={24} />}
          title="No Ledger Blocks Yet"
          description="Initialize demo data on /setup or cast a ballot to populate the tamper-evident ledger."
        />
      ) : (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#0B1F3A]">Tamper-Evident Ledger Explorer ({blocks.length} blocks)</h2>
            <span className="text-xs text-slate-500">Click any row for full block details</span>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 px-2">Block #</th>
                  <th className="py-2.5 px-2">Time</th>
                  <th className="py-2.5 px-2">Pseudonym</th>
                  <th className="py-2.5 px-2">Ciphertext</th>
                  <th className="py-2.5 px-2">Prev Hash</th>
                  <th className="py-2.5 px-2">Hash</th>
                  <th className="py-2.5 px-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((b) => {
                  const isBrokenHere = chainStatus && !chainStatus.valid && chainStatus.brokenAtIdx === b.idx;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBlock(b)}
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedBlock(b)}
                      className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${
                        isBrokenHere ? 'bg-red-50' : ''
                      }`}
                    >
                      <td className="py-3 px-2 font-mono font-bold text-[#0B1F3A]">#{b.idx}</td>
                      <td className="py-3 px-2 whitespace-nowrap text-slate-600">
                        {new Date(b.tsMs).toLocaleTimeString()}
                      </td>
                      <td className="py-3 px-2 font-mono text-slate-700">{shortenHex(b.pseudonym, 8, 4)}</td>
                      <td className="py-3 px-2 font-mono text-slate-500">{shortenHex(b.ciphertext, 10, 4)}</td>
                      <td className="py-3 px-2 font-mono text-slate-500">{shortenHex(b.prevHash, 8, 4)}</td>
                      <td className="py-3 px-2 font-mono text-[#0B1F3A]">{shortenHex(b.hash, 8, 4)}</td>
                      <td className="py-3 px-2">
                        {b.idx === 0 ? (
                          <Badge variant="navy">Genesis</Badge>
                        ) : b.status === 'active' ? (
                          <Badge variant="green">Active</Badge>
                        ) : (
                          <Badge variant="amber">Superseded</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {paginated.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBlock(b)}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0B1F3A]">Block #{b.idx}</span>
                  <Badge variant={b.idx === 0 ? 'navy' : b.status === 'active' ? 'green' : 'amber'}>
                    {b.idx === 0 ? 'Genesis' : b.status}
                  </Badge>
                </div>
                <div className="text-xs font-mono text-slate-600">Hash: {shortenHex(b.hash, 12, 6)}</div>
                <div className="text-[11px] text-slate-500">{new Date(b.tsMs).toLocaleString()}</div>
              </button>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                <ChevronLeft size={16} /> Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next <ChevronRight size={16} />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Side Drawer for Block Details */}
      {selectedBlock && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex justify-end"
          onClick={() => setSelectedBlock(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Block ${selectedBlock.idx} details`}
        >
          <div
            className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-extrabold text-lg text-[#0B1F3A]">Block #{selectedBlock.idx} Details</h3>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                aria-label="Close block details"
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="font-bold text-slate-500 uppercase">Status</div>
                <div className="mt-1">
                  <Badge variant={selectedBlock.status === 'active' ? 'green' : 'amber'}>
                    {selectedBlock.status.toUpperCase()}
                  </Badge>
                </div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">Timestamp</div>
                <div className="font-mono mt-1">{new Date(selectedBlock.tsMs).toISOString()} ({selectedBlock.tsMs})</div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">Voter Pseudonym (Salted/HMAC Hash)</div>
                <div className="font-mono break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200 mt-1">
                  {selectedBlock.pseudonym}
                </div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">RSA-OAEP 2048 Ciphertext</div>
                <div className="font-mono break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200 mt-1 max-h-40 overflow-y-auto">
                  {selectedBlock.ciphertext}
                </div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">Previous Hash</div>
                <div className="font-mono break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200 mt-1">
                  {selectedBlock.prevHash}
                </div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">SHA-256 Block Hash</div>
                <div className="font-mono break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200 mt-1">
                  {selectedBlock.hash}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
