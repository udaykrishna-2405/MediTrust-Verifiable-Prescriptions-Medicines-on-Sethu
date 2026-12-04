/**
 * An issued record (lab report + bill, pharmacy receipt) shown in full, to look at again or print.
 * The lab can re-open the PDF it issued (decrypted in the browser after the sha256 check).
 */
import { useState } from 'react';
import type { ApiClient, IssuedRecordDetail } from '@meditrust/shared';
import { decryptReport } from '../crypto';
import { fmtDateTime } from '../hooks';
import { Button } from './Button';
import { ErrorNotice } from './ErrorNotice';
import { Row } from './Page';
import { QrCode } from './Data';
import { ResultBanner, StatusBadge } from './Status';

const inr = (v: unknown) => (v ? `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—');
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

export function RecordDocument({ r, api }: { r: IssuedRecordDetail; api: Pick<ApiClient, 'getFile'> }) {
  const c = r.claims;
  const [pdf, setPdf] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const report = r.recordType === 'test_report';
  const title = report ? 'Lab report & bill' : r.recordType === 'receipt' ? 'Tax invoice / receipt' : 'Invoice';
  const openPdf = async () => {
    setBusy(true); setErr(null);
    try {
      const f = await api.getFile({ ref: r.report!.ref });
      setPdf(URL.createObjectURL(await decryptReport(f.ciphertextBase64, r.report!.key, r.report!.sha256)));
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const total = Number(c.total_amount ?? 0);
  const gst = Number(c.gst_amount ?? 0);
  return (
    <div className="mt-stack">
      <article className="mt-invoice">
        <header className="mt-inv-head">
          <div>
            <div className="mt-inv-title">{r.issuerName}</div>
            {typeof c.gstin === 'string' && <div className="mt-hint">GSTIN <span className="mt-mono">{c.gstin}</span></div>}
          </div>
          <div className="mt-inv-meta">
            <div className="mt-inv-label">{title}</div>
            <div><span className="mt-inv-label">No.</span> <strong className="mt-mono">{r.recordId.replace(/-/g, '').slice(0, 10).toUpperCase()}</strong></div>
            <div><span className="mt-inv-label">Date</span> {fmtDateTime(r.issuedAt)}</div>
            <div><StatusBadge status={r.status}>{r.status === 'revoked' ? 'Withdrawn' : r.status === 'suspended' ? 'Under review' : 'Valid'}</StatusBadge></div>
          </div>
        </header>
        {r.status !== 'active' && <div className="mt-inv-void">{r.status === 'revoked' ? 'WITHDRAWN' : 'UNDER REVIEW'}{r.statusReason ? ` — ${r.statusReason}` : ''}</div>}
        <section className="mt-inv-parties">
          <div className="mt-inv-party">
            <div className="mt-inv-label">{r.recordType === 'invoice' ? 'Bill to' : 'Patient'}</div>
            <strong>{String(c.patient_name ?? c.buyer_name ?? '—')}</strong>
            <div className="mt-hint mt-mono">{r.holderDid}</div>
          </div>
          {typeof c.order_id === 'string' && (
            <div className="mt-inv-party"><div className="mt-inv-label">Doctor's order</div><span className="mt-mono">{c.order_id}</span></div>
          )}
        </section>
        {report && (
          <table className="mt-inv-table">
            <thead><tr><th>Tests</th><th>Result summary</th></tr></thead>
            <tbody><tr><td>{list(c.tests).join(', ') || '—'}</td><td>{String(c.result_summary ?? '—')}</td></tr></tbody>
          </table>
        )}
        {list(c.items).length > 0 && (
          <table className="mt-inv-table">
            <thead><tr><th>#</th><th>Item</th>{list(c.batch_nos).length > 0 && <th>Batch</th>}</tr></thead>
            <tbody>{list(c.items).map((it, i) => <tr key={i}><td>{i + 1}</td><td>{it}</td>{list(c.batch_nos).length > 0 && <td className="mt-mono">{list(c.batch_nos)[i] ?? list(c.batch_nos)[0]}</td>}</tr>)}</tbody>
          </table>
        )}
        {c.total_amount != null && (
          <table className="mt-inv-table">
            <tbody>
              {gst > 0 && <tr><td className="num">Amount before GST</td><td className="num">{inr((total - gst).toFixed(2))}</td></tr>}
              {gst > 0 && <tr><td className="num">GST</td><td className="num">{inr(c.gst_amount)}</td></tr>}
              <tr className="mt-inv-total"><td className="num">{report ? 'Bill total' : 'Total'}</td><td className="num">{inr(c.total_amount)}</td></tr>
            </tbody>
          </table>
        )}
        <footer className="mt-inv-foot">
          <div className="mt-hint">Issued as a verifiable credential from {r.issuerName}'s DID on Sethu · {r.credentialId}. {report ? 'Doctors' : 'Anyone'} can scan the QR to check it is genuine and not withdrawn.</div>
          <QrCode value={r.verifyUrl} size={120} caption={report ? 'Scan to verify this report' : 'Scan to verify'} />
        </footer>
      </article>
      {report && r.report && (
        <div className="mt-stack mt-no-print">
          {err ? <ErrorNotice error={err} /> : null}
          <Row>
            <Button variant="secondary" loading={busy} onClick={() => void openPdf()}>Open report PDF</Button>
            {pdf && <a className="mt-btn mt-btn-secondary" href={pdf} download={`report-${r.recordId.slice(0, 8)}.pdf`}>Download PDF</a>}
          </Row>
          {pdf && <><ResultBanner status="verified" title="File matches the signed report" /><iframe title="Lab report" src={pdf} style={{ width: '100%', height: 520, border: 0 }} /></>}
        </div>
      )}
    </div>
  );
}
