import { useState } from 'react';
import { REVOCATION_REASONS, SUSPENSION_REASONS, decodeQr, type DocPayload, type OrgPayload } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, ResultBanner, Row, Scanner, SelectField, Spinner, StatusBadge, TextField, fmtDate, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { LicenceBulk } from './LicenceBulk';

const TYPES = ['doctor', 'lab', 'pharmacy', 'manufacturer'] as const;
const AUTH: Record<string, string> = { doctor: 'Tamil Nadu Medical Council', lab: 'TN Clinical Establishments Authority', pharmacy: 'Tamil Nadu Drugs Control', manufacturer: 'Tamil Nadu Drugs Control' };
type Action = 'suspend' | 'reinstate' | 'revoke';

export function Licences() {
  const { data, loading, error, reload } = useLoad(() => api.listLicences());
  const [showIssue, setShowIssue] = useState(false);
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');
  const [added, setAdded] = useState('');
  const [f, setF] = useState({ holderDid: '', licenceType: 'doctor', holderName: '', licenceNo: '', authority: AUTH.doctor, qualification: '', specialty: '', address: '', gstin: '', validUntil: '2030-03-31' });
  const [photo, setPhoto] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [act, setAct] = useState<{ id: string; name: string; action: Action } | null>(null);
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v, ...(k === 'licenceType' ? { authority: AUTH[v] } : {}) });

  const issue = async () => {
    const e: Record<string, string> = {};
    if (!/^did:/.test(f.holderDid)) e.holderDid = 'Paste or scan the holder’s DID';
    if (!f.holderName.trim()) e.holderName = 'Enter the name on the register';
    if (!f.licenceNo.trim()) e.licenceNo = 'Enter the licence number';
    if (f.licenceType === 'doctor' && !f.qualification.trim()) e.qualification = 'Doctors need a qualification';
    if (f.licenceType !== 'doctor' && !f.address.trim()) e.address = 'Enter the premises address';
    if (f.gstin && !/^[0-9A-Z]{15}$/.test(f.gstin)) e.gstin = 'GSTIN has 15 capital letters and digits';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.validUntil)) e.validUntil = 'Use YYYY-MM-DD';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setErr(null);
    try {
      await api.issueLicence({
        holderDid: f.holderDid.trim(), licenceType: f.licenceType as never, holderName: f.holderName.trim(), licenceNo: f.licenceNo.trim(), authority: f.authority,
        validUntil: f.validUntil, ...(f.qualification ? { qualification: f.qualification } : {}), ...(f.specialty ? { specialty: f.specialty } : {}),
        ...(f.address ? { address: f.address } : {}), ...(f.gstin ? { gstin: f.gstin } : {}), ...(photo ? { photoBase64: photo } : {}),
      });
      setAdded(`${f.holderName.trim()} added`); setF({ ...f, holderDid: '', holderName: '', licenceNo: '', qualification: '', specialty: '', address: '', gstin: '' }); setPhoto(''); await reload();
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  const onPhoto = (file?: File) => {
    if (!file) return;
    if (file.size > 140_000) { setErrs({ ...errs, photo: 'Use a photo under 140 KB' }); return; }
    const r = new FileReader(); r.onload = () => setPhoto(String(r.result)); r.readAsDataURL(file);
  };
  const onScan = (t: string) => {
    try { const d = decodeQr(t); if (d.kind === 'doc' || d.kind === 'org' || d.kind === 'pat') set('holderDid', (d.payload as DocPayload | OrgPayload).did); else throw new Error('Scan a Doctor QR or counter QR'); }
    catch (x) { setErr(x); }
  };
  const doAct = async () => {
    if (act!.action !== 'reinstate' && text.trim().length < 3) { setErrs({ act: 'Say why, in a few words' }); return; }
    setBusy(true); setErr(null);
    try {
      const p = { credentialId: act!.id };
      if (act!.action === 'suspend') await api.suspendCredential(p, { reasonCode: reason, reasonText: text.trim() });
      else if (act!.action === 'revoke') await api.revokeCredential(p, { reasonCode: reason, reasonText: text.trim() });
      else await api.reinstateCredential(p, text.trim() ? { note: text.trim() } : {});
      setAct(null); setText(''); await reload();
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  const reasons = act?.action === 'revoke' ? REVOCATION_REASONS['sudophish-licence-v1'] : SUSPENSION_REASONS['sudophish-licence-v1'];

  return (
    <Page title="Licences" subtitle="Every licence is a credential on Sethu. Suspend, reinstate or revoke takes effect everywhere at once."
      actions={<Button onClick={() => setShowIssue(!showIssue)}>{showIssue ? 'Close' : 'Add licence'}</Button>}>
      {error ? <ErrorNotice error={error} /> : null}
      {err ? <ErrorNotice error={err} /> : null}
      {added && <ResultBanner status="verified" title="Licence added" detail={added} />}
      {showIssue && (
        <Card title="Add licence">
          <div className="mt-stack">
            <div className="mt-row" role="tablist" aria-label="How to add">
              <Button size="sm" role="tab" aria-selected={addMode === 'single'} variant={addMode === 'single' ? 'primary' : 'secondary'} onClick={() => setAddMode('single')}>Single</Button>
              <Button size="sm" role="tab" aria-selected={addMode === 'bulk'} variant={addMode === 'bulk' ? 'primary' : 'secondary'} onClick={() => setAddMode('bulk')}>Bulk (Excel)</Button>
            </div>
          </div>
          {addMode === 'bulk' ? <LicenceBulk onFinished={() => void reload()} /> : (
          <div className="mt-stack">
            <SelectField label="Licence for" value={f.licenceType} onChange={(e) => set('licenceType', e.target.value)} options={TYPES.map((t) => ({ value: t, label: t }))} />
            <TextField label="Holder DID" className="mt-input mt-mono" value={f.holderDid} onChange={(e) => set('holderDid', e.target.value)} error={errs.holderDid} placeholder="did:sethu:…" />
            <details><summary className="mt-hint">Scan their Doctor QR or counter QR instead</summary><Scanner onScan={onScan} /></details>
            <div className="mt-grid-2">
              <TextField label="Name on the register" value={f.holderName} onChange={(e) => set('holderName', e.target.value)} error={errs.holderName} />
              <TextField label="Licence / registration no." value={f.licenceNo} onChange={(e) => set('licenceNo', e.target.value)} error={errs.licenceNo} />
              <TextField label="Authority" value={f.authority} onChange={(e) => set('authority', e.target.value)} />
              <TextField label="Valid until" type="date" value={f.validUntil} onChange={(e) => set('validUntil', e.target.value)} error={errs.validUntil} />
              {f.licenceType === 'doctor' ? (
                <>
                  <TextField label="Qualification" value={f.qualification} onChange={(e) => set('qualification', e.target.value)} error={errs.qualification} placeholder="MBBS, MD (Paediatrics)" />
                  <TextField label="Specialty" value={f.specialty} onChange={(e) => set('specialty', e.target.value)} />
                </>
              ) : (
                <>
                  <TextField label="Premises address" value={f.address} onChange={(e) => set('address', e.target.value)} error={errs.address} />
                  <TextField label="GSTIN" value={f.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} error={errs.gstin} />
                </>
              )}
            </div>
            {f.licenceType === 'doctor' && (
              <label className="mt-field"><span className="mt-label">Register photo (shown on the Doctor QR page)</span>
                <input type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />{errs.photo && <span className="mt-error">{errs.photo}</span>}</label>
            )}
            <Row><Button loading={busy} onClick={() => void issue()}>Add licence</Button></Row>
          </div>
          )}
        </Card>
      )}
      {act && (
        <Card title={`${act.action[0].toUpperCase()}${act.action.slice(1)} · ${act.name}`}>
          <div className="mt-stack">
            {act.action === 'revoke' && <ResultBanner tone="bad" title="Permanent" detail="A revoked licence cannot be restored; you would issue a new one." />}
            {act.action !== 'reinstate' && <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={reasons.map((r) => ({ value: r, label: r.replace(/_/g, ' ') }))} />}
            <TextField label={act.action === 'reinstate' ? 'Note (optional)' : 'Explanation (kept off-chain)'} value={text} onChange={(e) => { setText(e.target.value); setErrs({}); }} error={errs.act} />
            <Row><Button variant={act.action === 'revoke' ? 'danger' : 'primary'} loading={busy} onClick={() => void doAct()}>Confirm</Button><Button variant="ghost" onClick={() => setAct(null)}>Back</Button></Row>
          </div>
        </Card>
      )}
      {loading ? <Spinner /> : (
        <DataTable rows={data ?? []} empty="No licences yet" columns={[
          { header: 'Holder', cell: (l) => <><strong>{l.holderName}</strong><div className="mt-hint">{l.licenceType} · {l.licenceNo}</div></> },
          { header: 'Authority', cell: (l) => l.authority },
          { header: 'Valid until', cell: (l) => fmtDate(l.validUntil) },
          { header: 'Status', cell: (l) => <><StatusBadge status={l.status} />{l.statusReason && <div className="mt-hint">{l.statusReason}</div>}</> },
          { header: '', cell: (l) => (
            <Row>
              {l.status === 'active' && <Button size="sm" variant="ghost" onClick={() => { setAct({ id: l.credentialId, name: l.holderName, action: 'suspend' }); setReason(SUSPENSION_REASONS['sudophish-licence-v1'][0]); }}>Suspend</Button>}
              {l.status === 'suspended' && <Button size="sm" variant="ghost" onClick={() => setAct({ id: l.credentialId, name: l.holderName, action: 'reinstate' })}>Reinstate</Button>}
              {l.status !== 'revoked' && <Button size="sm" variant="ghost" onClick={() => { setAct({ id: l.credentialId, name: l.holderName, action: 'revoke' }); setReason(REVOCATION_REASONS['sudophish-licence-v1'][0]); }}>Revoke</Button>}
            </Row>
          ) },
        ]} />
      )}
    </Page>
  );
}
