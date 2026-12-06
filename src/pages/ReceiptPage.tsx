import { Link } from 'react-router-dom';
import { CheckCircle2, Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useTranslations } from '../i18n/translations';
import { AlertBanner, Badge, Button, Card, EmptyState } from '../components/ui';

export default function ReceiptPage() {
  const { language, lastReceipt } = useApp();
  const t = useTranslations(language);

  if (!lastReceipt) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <EmptyState
          icon={<ShieldCheck size={26} />}
          title="No Recent Receipt Found"
          description="Cast a ballot first to receive your cryptographic receipt hash."
          action={<Link to="/ballot"><Button variant="saffron">Go to Ballot</Button></Link>}
        />
      </div>
    );
  }

  function handleDownloadTxt() {
    if (!lastReceipt) return;
    const text = [
      'E-MATDAAN — DIGITAL VOTING RECEIPT',
      '========================================',
      `Election      : ${lastReceipt.electionTitle} (${lastReceipt.post})`,
      `Status        : Recorded as cast`,
      `Block Number  : #${lastReceipt.idx}`,
      `Timestamp     : ${new Date(lastReceipt.tsMs).toLocaleString()}`,
      `Receipt Hash  : ${lastReceipt.hash}`,
      `Previous Hash : ${lastReceipt.prevHash}`,
      '',
      'NOTE: For ballot secrecy, this receipt NEVER shows which candidate you voted for.',
      'Verify inclusion at /audit?receipt=' + lastReceipt.hash,
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ematdaan-receipt-block-${lastReceipt.idx}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <Card className="text-center space-y-4 border-emerald-200">
        <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-[#138808] flex items-center justify-center mx-auto">
          <CheckCircle2 size={34} />
        </div>
        <div>
          <Badge variant="green">{t.receipt.status}</Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] mt-2">{t.receipt.title}</h1>
          <p className="text-xs text-slate-500 mt-1">
            {lastReceipt.electionTitle} &bull; {lastReceipt.post}
          </p>
        </div>

        <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 text-left space-y-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{t.receipt.receiptId}</div>
            <div className="font-mono text-xs sm:text-sm text-[#0B1F3A] break-all mt-1 bg-white p-2.5 rounded-xl border border-slate-200">
              {lastReceipt.hash}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="bg-white p-3 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">{t.receipt.blockNum}</div>
              <div className="font-bold text-[#0B1F3A]">#{lastReceipt.idx}</div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">{t.receipt.timestamp}</div>
              <div className="font-bold text-[#0B1F3A]">{new Date(lastReceipt.tsMs).toLocaleString()}</div>
            </div>
          </div>
        </div>

        <AlertBanner variant="info">
          For ballot secrecy, your receipt proves inclusion in the tamper-evident ledger without revealing your candidate choice.
        </AlertBanner>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Button type="button" variant="outline" onClick={handleDownloadTxt} className="flex-1">
            <Download size={16} /> {t.receipt.downloadBtn}
          </Button>
          <Link to={`/audit?receipt=${encodeURIComponent(lastReceipt.hash)}`} className="flex-1">
            <Button type="button" variant="primary" className="w-full">
              <Search size={16} /> {t.receipt.verifyBtn}
            </Button>
          </Link>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-600 text-left">{t.receipt.revoteNote}</p>
          <Link to="/ballot" className="shrink-0">
            <Button type="button" variant="saffron" size="sm">
              <RefreshCw size={15} /> {t.receipt.revoteBtn}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
