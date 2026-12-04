/** Printable GST invoice (manufacturer → pharmacy). Used by the manufacturer and the receiving pharmacy. */
import type { Invoice } from '@meditrust/shared';
import { fmtDate, fmtDateTime } from '../hooks';
import { QrCode } from './Data';
import { StatusBadge } from './Status';

const inr = (v: string) => `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Party({ title, p }: { title: string; p: Invoice['seller'] }) {
  return (
    <div className="mt-inv-party">
      <div className="mt-inv-label">{title}</div>
      <strong>{p.name}</strong>
      {p.address && <div>{p.address}</div>}
      {p.gstin && <div>GSTIN: <span className="mt-mono">{p.gstin}</span></div>}
      {p.licenceNo && <div>Licence: {p.licenceNo}</div>}
      <div className="mt-hint mt-mono">{p.did}</div>
    </div>
  );
}

export function InvoiceDocument({ inv, verifyValue }: { inv: Invoice; verifyValue?: string }) {
  const cgst = (Number(inv.gstAmount) / 2).toFixed(2);
  return (
    <article className="mt-invoice">
      <header className="mt-inv-head">
        <div>
          <div className="mt-inv-title">Tax Invoice</div>
          <div className="mt-hint">Signed credential on Sethu · {inv.credentialId}</div>
        </div>
        <div className="mt-inv-meta">
          <div><span className="mt-inv-label">Invoice no.</span> <strong className="mt-mono">{inv.invoiceNo}</strong></div>
          <div><span className="mt-inv-label">Date</span> {fmtDate(inv.issuedAt)}</div>
          <div><span className="mt-inv-label">Dispatch</span> <span className="mt-mono">{inv.dispatchId}</span></div>
          <div><StatusBadge status={inv.status}>{inv.status === 'revoked' ? 'Withdrawn' : inv.status === 'suspended' ? 'On hold' : 'Valid'}</StatusBadge></div>
        </div>
      </header>
      {inv.status !== 'active' && <div className="mt-inv-void">{inv.status === 'revoked' ? 'WITHDRAWN' : 'ON HOLD'}{inv.statusReason ? ` — ${inv.statusReason}` : ''}</div>}
      <section className="mt-inv-parties">
        <Party title="Seller (manufacturer)" p={inv.seller} />
        <Party title="Bill to / ship to (pharmacy)" p={inv.buyer} />
      </section>
      <table className="mt-inv-table">
        <thead><tr><th>#</th><th>Item</th><th>Batch</th><th>Expiry</th><th className="num">Qty (packs)</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
        <tbody>
          {inv.lines.map((l, i) => (
            <tr key={i}><td>{i + 1}</td><td>{l.description}</td><td className="mt-mono">{l.batchNo}</td><td>{fmtDate(l.expiryDate)}</td>
              <td className="num">{l.quantity}</td><td className="num">{inr(l.unitPrice)}</td><td className="num">{inr(l.amount)}</td></tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={6} className="num">Taxable value</td><td className="num">{inr(inv.subtotal)}</td></tr>
          <tr><td colSpan={6} className="num">CGST {Number(inv.gstRatePercent) / 2}%</td><td className="num">{inr(cgst)}</td></tr>
          <tr><td colSpan={6} className="num">SGST {Number(inv.gstRatePercent) / 2}%</td><td className="num">{inr((Number(inv.gstAmount) - Number(cgst)).toFixed(2))}</td></tr>
          <tr className="mt-inv-total"><td colSpan={6} className="num">Total</td><td className="num">{inr(inv.total)}</td></tr>
        </tfoot>
      </table>
      <footer className="mt-inv-foot">
        <div className="mt-hint">
          This invoice is a verifiable credential issued by {inv.seller.name}'s DID on Sethu. Its status is checked live:
          a withdrawn invoice shows as withdrawn everywhere. Generated {fmtDateTime(new Date().toISOString())}.
        </div>
        {(verifyValue ?? inv.verifyUrl) && <QrCode value={verifyValue ?? inv.verifyUrl} size={120} caption="Scan to verify this invoice" />}
      </footer>
    </article>
  );
}
