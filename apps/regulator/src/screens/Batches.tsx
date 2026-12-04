import { useState } from 'react';
import { decodeQr, type BatchHistoryEvent, type CreateBatchResult, type DispatchResult, type LicenceCheck, type OrgPayload } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, KeyValue, Page, QrCode, ResultBanner, Row, Scanner, Spinner, StatusBadge, TextField, fmtDate, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';

const today = () => new Date().toISOString().slice(0, 10);
const plusYears = (n: number) => { const d = new Date(); d.setFullYear(d.getFullYear() + n); return d.toISOString().slice(0, 10); };

/** Manufacturer: create batches (Sethu asset + pack serials), print pack QRs, dispatch to licensed pharmacies, see history. */
export function Batches() {
  const { data, loading, error, reload } = useLoad(() => api.listBatches());
  const [mode, setMode] = useState<'list' | 'create' | 'dispatch' | 'history'>('list');
  const [sel, setSel] = useState('');
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});

  // create
  const [f, setF] = useState({ brand: '', generic: '', strength: '', formulationVersion: 'F1', batchNo: '', mfgDate: today(), expiryDate: plusYears(2), mfgLicenceNo: '', packCount: '20' });
  const [created, setCreated] = useState<CreateBatchResult | null>(null);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const create = async () => {
    const e: Record<string, string> = {};
    if (!f.brand.trim()) e.brand = 'Enter the brand name';
    if (!f.generic.trim()) e.generic = 'Enter the generic name';
    if (!/^[A-Z0-9]{2,12}$/.test(f.batchNo)) e.batchNo = '2–12 capital letters or digits';
    if (!f.mfgLicenceNo.trim()) e.mfgLicenceNo = 'Enter your manufacturing licence no.';
    if (f.expiryDate <= f.mfgDate) e.expiryDate = 'Expiry must be after manufacture';
    const n = Number(f.packCount);
    if (!Number.isInteger(n) || n < 1 || n > 2000) e.packCount = '1 to 2000 packs';
    setErrs(e); if (Object.keys(e).length) return;
    setBusy(true); setErr(null);
    try {
      const r = await api.createBatch({ brand: f.brand.trim(), generic: f.generic.trim(), ...(f.strength ? { strength: f.strength } : {}), formulationVersion: f.formulationVersion,
        batchNo: f.batchNo, mfgDate: f.mfgDate, expiryDate: f.expiryDate, mfgLicenceNo: f.mfgLicenceNo.trim(), packCount: n });
      setCreated(r); await reload();
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };

  // dispatch
  const [pharmacyDid, setPharmacyDid] = useState('');
  const [lic, setLic] = useState<LicenceCheck | null>(null);
  const [qty, setQty] = useState('10');
  const [price, setPrice] = useState('2.50');
  const [sent, setSent] = useState<DispatchResult | null>(null);
  const check = async (did: string) => {
    setPharmacyDid(did); setLic(null); setErr(null);
    try { setLic(await api.checkLicence({ did })); } catch (x) { setErr(x); }
  };
  const onScan = (t: string) => {
    try { const d = decodeQr(t); if (d.kind !== 'org') throw new Error('Scan the pharmacy’s counter QR'); void check((d.payload as OrgPayload).did); }
    catch (x) { setErr(x); }
  };
  const dispatch = async () => {
    const e: Record<string, string> = {};
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) e.qty = 'Whole number of packs';
    if (!/^\d+\.\d{2}$/.test(price)) e.price = 'Like 2.50';
    setErrs(e); if (Object.keys(e).length) return;
    setBusy(true); setErr(null);
    try { setSent(await api.dispatchBatch({ batchNo: sel }, { pharmacyDid, quantity: n, unitPrice: price })); await reload(); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  };

  // history
  const [hist, setHist] = useState<BatchHistoryEvent[] | null>(null);
  const openHistory = async (b: string) => {
    setSel(b); setMode('history'); setHist(null);
    try { setHist(await api.getBatchHistory({ batchNo: b })); } catch (x) { setErr(x); }
  };
  const back = () => { setMode('list'); setCreated(null); setSent(null); setLic(null); setPharmacyDid(''); setErr(null); setErrs({}); };

  if (mode === 'create') return (
    <Page title={created ? `Batch ${created.batch.batchNo}` : 'New batch'} subtitle="Registers the batch as a Sethu asset and a Merkle root of every pack serial."
      actions={<Row>{created && <Button variant="secondary" className="mt-no-print" onClick={() => window.print()}>Print pack labels</Button>}<Button variant="ghost" className="mt-no-print" onClick={back}>Back</Button></Row>}>
      {err ? <ErrorNotice error={err} /> : null}
      {!created ? (
        <Card>
          <div className="mt-stack">
            <div className="mt-grid-2">
              <TextField label="Brand" value={f.brand} onChange={(e) => set('brand', e.target.value)} error={errs.brand} />
              <TextField label="Generic" value={f.generic} onChange={(e) => set('generic', e.target.value)} error={errs.generic} />
              <TextField label="Strength" value={f.strength} onChange={(e) => set('strength', e.target.value)} placeholder="500 mg" />
              <TextField label="Formulation version" value={f.formulationVersion} onChange={(e) => set('formulationVersion', e.target.value)} />
              <TextField label="Batch no." value={f.batchNo} onChange={(e) => set('batchNo', e.target.value.toUpperCase())} error={errs.batchNo} />
              <TextField label="Manufacturing licence no." value={f.mfgLicenceNo} onChange={(e) => set('mfgLicenceNo', e.target.value)} error={errs.mfgLicenceNo} />
              <TextField label="Manufactured" type="date" value={f.mfgDate} onChange={(e) => set('mfgDate', e.target.value)} />
              <TextField label="Expiry" type="date" value={f.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} error={errs.expiryDate} />
              <TextField label="Packs" inputMode="numeric" value={f.packCount} onChange={(e) => set('packCount', e.target.value)} error={errs.packCount} />
            </div>
            <Row><Button loading={busy} onClick={() => void create()}>Create on Sethu</Button></Row>
          </div>
        </Card>
      ) : (
        <>
          <ResultBanner status="verified" title="Batch registered" detail={`${created.packs.length} pack serials · Merkle root ${created.merkleRoot.slice(0, 18)}…`} />
          <div className="mt-grid-2">
            {created.packs.slice(0, 200).map((p) => (
              <Card key={p.serial}><QrCode value={p.url} caption={`${created.batch.brand} · ${created.batch.batchNo} · ${p.serial}`} /></Card>
            ))}
          </div>
          {created.packs.length > 200 && <p className="mt-hint">Showing the first 200 labels.</p>}
        </>
      )}
    </Page>
  );

  if (mode === 'dispatch') return (
    <Page title={`Dispatch ${sel}`} subtitle="We check the pharmacy’s licence on Sethu first. The batch asset moves to them with a batch credential and a GST invoice."
      actions={<Button variant="ghost" onClick={back}>Back</Button>}>
      {err ? <ErrorNotice error={err} /> : null}
      {sent ? (
        <Card>
          <ResultBanner status="verified" title={`Sent to ${sent.pharmacyName}`} detail="Batch credential and invoice issued to the pharmacy." />
          <KeyValue items={[{ label: 'Dispatch', value: sent.dispatchId }, { label: 'Batch credential', value: sent.credentialId }, { label: 'Invoice', value: sent.invoiceCredentialId }, { label: 'Asset owner now', value: sent.assetOwnerDid }]} />
        </Card>
      ) : (
        <Card>
          <div className="mt-stack">
            <Scanner onScan={onScan} />
            <Row>
              <TextField label="…or pharmacy DID" className="mt-input mt-mono" value={pharmacyDid} onChange={(e) => { setPharmacyDid(e.target.value); setLic(null); }} />
              <Button variant="secondary" disabled={!/^did:/.test(pharmacyDid)} onClick={() => void check(pharmacyDid.trim())}>Check licence</Button>
            </Row>
            {lic && (lic.found && lic.licenceType === 'pharmacy' && lic.status === 'active' ? (
              <ResultBanner status="verified" title={`${lic.holderName} — licensed pharmacy`} detail={`${lic.licenceNo} · ${lic.authority} · valid until ${fmtDate(lic.validUntil!)}`} />
            ) : (
              <ResultBanner status="failed" title="Not a licensed pharmacy" detail={lic.found ? `Licence is ${lic.status} (${lic.licenceType})` : 'No licence found for this DID'} />
            ))}
            {lic?.found && lic.licenceType === 'pharmacy' && lic.status === 'active' && (
              <>
                <div className="mt-grid-2">
                  <TextField label="Packs" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} error={errs.qty} />
                  <TextField label="Unit price (₹)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} error={errs.price} />
                </div>
                <Row><Button loading={busy} onClick={() => void dispatch()}>Dispatch and invoice</Button></Row>
              </>
            )}
          </div>
        </Card>
      )}
    </Page>
  );

  if (mode === 'history') return (
    <Page title={`History · ${sel}`} subtitle="From the Sethu asset log." actions={<Button variant="ghost" onClick={back}>Back</Button>}>
      {err ? <ErrorNotice error={err} /> : null}
      {!hist ? <Spinner /> : (
        <DataTable rows={hist} empty="No events" columns={[
          { header: 'When', cell: (h) => fmtDateTime(h.at) },
          { header: 'Event', cell: (h) => <StatusBadge status={h.event === 'recalled' ? 'revoked' : h.event === 'on_hold' ? 'suspended' : 'active'}>{h.event.replace('_', ' ')}</StatusBadge> },
          { header: 'To', cell: (h) => h.toName ?? (h.toDid ? <span className="mt-mono">{h.toDid.slice(0, 24)}…</span> : '—') },
          { header: 'Note', cell: (h) => h.note ?? '' },
        ]} />
      )}
    </Page>
  );

  return (
    <Page title="Batches" subtitle="Each batch is a Sethu asset. Pharmacies verify your licence on every stock read." actions={<Button onClick={() => setMode('create')}>New batch</Button>}>
      {error ? <ErrorNotice error={error} /> : null}
      {err ? <ErrorNotice error={err} /> : null}
      {loading ? <Spinner /> : (
        <DataTable rows={data ?? []} empty="No batches yet" columns={[
          { header: 'Batch', cell: (b) => <><strong>{b.batchNo}</strong><div className="mt-hint">{b.brand} · {b.generic}{b.strength ? ` ${b.strength}` : ''}</div></> },
          { header: 'Packs', cell: (b) => b.packCount },
          { header: 'Expiry', cell: (b) => fmtDate(b.expiryDate) },
          { header: 'Status', cell: (b) => <StatusBadge status={b.status === 'recalled' ? 'revoked' : b.status === 'on_hold' ? 'suspended' : 'active'}>{b.status.replace('_', ' ')}</StatusBadge> },
          { header: '', cell: (b) => (
            <Row>
              {b.status === 'active' && <Button size="sm" onClick={() => { setSel(b.batchNo); setMode('dispatch'); }}>Dispatch</Button>}
              <Button size="sm" variant="ghost" onClick={() => void openHistory(b.batchNo)}>History</Button>
            </Row>
          ) },
        ]} />
      )}
    </Page>
  );
}
