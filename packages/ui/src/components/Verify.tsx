import type { DoctorProfile, LicenceCheck, OrderVerifyResult, PackVerifyResult } from '@meditrust/shared';
import { KeyValue } from './Data';
import { CheckList, ResultBanner, StatusBadge } from './Status';
import { fmtDate, fmtDateTime } from '../hooks';

const LICENCE_WORD: Record<string, string> = { doctor: 'Registered doctor', lab: 'Licensed lab', pharmacy: 'Licensed pharmacy', manufacturer: 'Licensed manufacturer' };

/** "Trusted by MediTrust" — a counter QR or DID checked live against its government licence. */
export function LicenceCheckView({ c, expect }: { c: LicenceCheck; expect?: string }) {
  const ok = c.found && c.status === 'active' && (!expect || c.licenceType === expect);
  return (
    <div className="mt-stack">
      <ResultBanner status={ok ? 'verified' : 'failed'}
        title={ok ? `Trusted by MediTrust · ${LICENCE_WORD[c.licenceType!] ?? 'Licensed'}` : c.found ? `Licence ${c.status}` : 'No licence found'}
        detail={ok ? c.holderName : c.found ? `${c.holderName} — do not rely on this ${c.licenceType}` : 'This code is not linked to any licence from the regulator.'} />
      {c.found && (
        <KeyValue items={[
          { label: 'Name', value: c.holderName },
          { label: 'Licence', value: `${c.licenceType} · ${c.licenceNo}` },
          { label: 'Issued by', value: c.authority },
          { label: 'Status', value: <StatusBadge status={c.status} /> },
          ...(c.validUntil ? [{ label: 'Valid until', value: fmtDate(c.validUntil) }] : []),
          { label: 'Checked', value: `${fmtDateTime(c.checkedAt)} · ${c.registerSource ?? 'Sethu'}` },
        ]} />
      )}
    </div>
  );
}

const PACK_TEXT: Record<PackVerifyResult['result'], string> = {
  genuine: 'This pack is registered by a licensed manufacturer and has not been sold before.',
  recalled: 'Do not use. The manufacturer recalled this batch.',
  on_hold: 'This batch is under a quality check. Ask the pharmacist before using it.',
  expired: 'This pack is past its expiry date.',
  already_dispensed: 'This pack was already sold. If you just bought it, ask the seller.',
  suspected_clone: 'The same code was scanned in different places. This may be a copy — report it.',
  invalid: 'This code is not a MediTrust pack.',
};

export function PackResultView({ r }: { r: PackVerifyResult }) {
  return (
    <div className="mt-stack">
      <ResultBanner status={r.result} title={r.result === 'genuine' ? 'Genuine medicine' : undefined} detail={PACK_TEXT[r.result]} />
      {r.batch && (
        <KeyValue items={[
          { label: 'Medicine', value: `${r.batch.brand} (${r.batch.generic}${r.batch.strength ? ` ${r.batch.strength}` : ''})` },
          { label: 'Maker', value: r.batch.manufacturerName },
          { label: 'Batch', value: `${r.batch.batchNo} · v${r.batch.formulationVersion}` },
          { label: 'Made / expires', value: `${fmtDate(r.batch.mfgDate)} → ${fmtDate(r.batch.expiryDate)}` },
          ...(r.serial ? [{ label: 'Pack serial', value: <span className="mt-mono">{r.serial}</span> }] : []),
          ...(r.sale ? [{ label: 'Sold by', value: `${r.sale.pharmacyName}, ${fmtDateTime(r.sale.soldAt)}` }] : []),
          ...(r.revocation ? [{ label: 'Reason', value: `${r.revocation.reasonText} (${fmtDate(r.revocation.at)})` }] : []),
        ]} />
      )}
    </div>
  );
}

export function OrderVerifyView({ r }: { r: OrderVerifyResult }) {
  return (
    <div className="mt-stack">
      <ResultBanner status={r.outcome} title={r.outcome === 'valid' ? `Genuine ${r.orderType === 'test' ? 'test order' : 'prescription'}` : undefined}
        detail={r.outcome === 'valid' ? 'Issued and approved by a licensed doctor. Medical details are not shown here.' : undefined} />
      <KeyValue items={[
        ...(r.doctor ? [{ label: 'Doctor', value: `${r.doctor.name} · ${r.doctor.regNo}` }, { label: 'Licence', value: <StatusBadge status={r.doctor.licenceStatus} /> }] : []),
        ...(r.authorisation ? [{ label: 'Approved', value: `${fmtDateTime(r.authorisation.authorisedAt)} · ${r.authorisation.approvalVerified ? 'doctor approval verified' : 'doctor approval NOT verified'}` }] : []),
        ...(r.fill ? [{ label: 'Given so far', value: <><StatusBadge status={r.fill.status} /> {r.fill.fills} visit{r.fill.fills === 1 ? '' : 's'}{r.fill.lastFilledAt ? `, last ${fmtDateTime(r.fill.lastFilledAt)}` : ''}</> }] : []),
        ...(r.validUntil ? [{ label: 'Valid until', value: fmtDate(r.validUntil) }] : []),
      ]} />
      <CheckList checks={r.checks} />
    </div>
  );
}

/** Doctor Identity QR. Amber until confirmed in person: the QR proves the licence, not who is holding it. */
export function DoctorProfileView({ p, confirmed }: { p: DoctorProfile; confirmed?: boolean }) {
  const l = p.licence;
  const active = l.status === 'active';
  return (
    <div className="mt-stack">
      <ResultBanner tone={!active ? 'bad' : confirmed ? 'ok' : 'warn'}
        title={!active ? `Licence ${l.status}` : confirmed ? 'Confirmed in person' : 'Licence is real — confirm the person'}
        detail={!active ? 'Do not consult this person as a doctor.' : confirmed ? 'The doctor approved this check from their own signed-in MediTrust account.' : 'Compare the photo, or ask them to approve a live check on their phone.'} />
      {l.photoDataUrl && <img className="mt-photo" src={l.photoDataUrl} alt={`Register photo of ${l.holderName}`} />}
      <KeyValue items={[
        { label: 'Name', value: l.holderName },
        { label: 'Registration', value: l.licenceNo },
        { label: 'Council', value: l.authority },
        ...(l.qualification ? [{ label: 'Qualification', value: l.qualification }] : []),
        ...(l.specialty ? [{ label: 'Specialty', value: l.specialty }] : []),
        { label: 'Status', value: <StatusBadge status={l.status} /> },
        { label: 'Valid until', value: fmtDate(l.validUntil) },
        { label: 'Checked', value: `${fmtDateTime(p.checkedAt)} · ${p.statusSource === 'sethu' ? 'Sethu' : 'MediTrust ledger'}` },
      ]} />
    </div>
  );
}
