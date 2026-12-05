/** Printable prescription / test order with its Order QR. Used by the doctor (reprint) and the patient. */
import type { PrescriptionPrint } from '@meditrust/shared';
import { fmtDate, fmtDateTime } from '../hooks';
import { QrCode } from './Data';
import { StatusBadge } from './Status';

const STATUS_WORD: Record<string, string> = { issued: 'Valid', partly_filled: 'Partly given', used_up: 'Used up', expired: 'Expired', cancelled: 'Cancelled' };

export function PrescriptionDocument({ p }: { p: PrescriptionPrint }) {
  const m = p.medicine;
  const inactive = p.status === 'cancelled' || p.status === 'used_up' || p.status === 'expired';
  return (
    <article className="mt-invoice mt-rx">
      <header className="mt-inv-head">
        <div>
          <div className="mt-inv-title">{/^dr\.?\s/i.test(p.doctor.name) ? p.doctor.name : `Dr. ${p.doctor.name}`}</div>
          {p.doctor.hospital && <div><strong>{p.doctor.hospital}</strong></div>}
          <div>{[p.doctor.qualification, p.doctor.specialty].filter(Boolean).join(' · ')}</div>
          <div className="mt-hint">Reg. no. {p.doctor.regNo}{p.doctor.authority ? ` · ${p.doctor.authority}` : ''}</div>
          {p.doctor.address && <div className="mt-hint">{p.doctor.address}</div>}
        </div>
        <div className="mt-inv-meta">
          <div className="mt-inv-label">{p.orderType === 'medicine' ? 'Prescription' : 'Test order'}</div>
          <div><span className="mt-inv-label">Date</span> {fmtDateTime(p.issuedAt)}</div>
          <div><span className="mt-inv-label">Valid until</span> {fmtDate(p.validUntil)}</div>
          <div><span className="mt-inv-label">Order</span> <span className="mt-mono">{p.contentHashShort}</span></div>
          <div><StatusBadge status={p.status}>{STATUS_WORD[p.status] ?? p.status}</StatusBadge></div>
        </div>
      </header>
      {inactive && <div className="mt-inv-void">{(STATUS_WORD[p.status] ?? p.status).toUpperCase()} — not valid for dispensing</div>}
      <section className="mt-inv-parties">
        <div className="mt-inv-party">
          <div className="mt-inv-label">Patient</div>
          <strong>{p.patient.name}</strong>
          <div>Age band {p.patient.ageBand}{p.patient.weightKg ? ` · ${p.patient.weightKg} kg` : ''}</div>
          {p.patient.healthId && <div>Health ID <span className="mt-mono">{p.patient.healthId}</span></div>}
        </div>
        {p.diagnosis && (
          <div className="mt-inv-party">
            <div className="mt-inv-label">Diagnosis</div>
            <div>{p.diagnosis}</div>
          </div>
        )}
      </section>
      <div className="mt-rx-symbol" aria-hidden="true">℞</div>
      {m && (
        <table className="mt-inv-table">
          <thead><tr><th>Medicine</th><th>Form</th><th>Dosage</th><th className="num">Total</th><th className="num">Max per visit</th></tr></thead>
          <tbody><tr>
            <td><strong>{m.generic}</strong>{m.strength ? ` ${m.strength}` : ''}{m.schedule && m.schedule !== 'OTC' ? <span className="mt-hint"> · Schedule {m.schedule}</span> : null}</td>
            <td>{m.form ?? '—'}</td><td>{m.dosage ?? '—'}</td>
            <td className="num">{m.quantityTotal ?? '—'}</td><td className="num">{m.maxPerFill ?? '—'}</td>
          </tr></tbody>
        </table>
      )}
      {p.tests && (
        <table className="mt-inv-table">
          <thead><tr><th>#</th><th>Test</th></tr></thead>
          <tbody>{p.tests.map((t, i) => <tr key={t}><td>{i + 1}</td><td>{t}</td></tr>)}</tbody>
          {p.testNotes && <tfoot><tr><td colSpan={2}><span className="mt-inv-label">Notes</span> {p.testNotes}</td></tr></tfoot>}
        </table>
      )}
      {p.given && m?.quantityTotal != null && (
        <div className="mt-hint">Given so far: {m.quantityTotal - (p.given.quantityLeft ?? 0)} of {m.quantityTotal} over {p.given.fills} visit{p.given.fills === 1 ? '' : 's'}.</div>
      )}
      <footer className="mt-inv-foot">
        <div className="mt-hint">
          Signed from {p.doctor.name}'s DID on Sethu ({p.doctor.did}). Scan the Order QR to check it is genuine and how much is left.
          It shows no medical details; the pharmacy or lab asks the patient's vault for those. Printed {fmtDateTime(new Date().toISOString())}.
        </div>
        <QrCode value={p.verifyUrl} size={140} caption="Order QR" />
      </footer>
    </article>
  );
}
