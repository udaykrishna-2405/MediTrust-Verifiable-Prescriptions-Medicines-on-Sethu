import { useState } from 'react';
import { decodeQr, MediTrustApiError, type DispenseResult, type OrdPayload, type PackVerifyResult, type PresentationRequest } from '@meditrust/shared';
import { AskPatient, Button, Card, ErrorNotice, KeyValue, Page, ResultBanner, Row, Scanner, StatusBadge, TextField, VerificationView, useLoad } from '@meditrust/ui';
import { api } from '../api';

interface ScannedPack { qr: string; serial: string; batchNo: string; brand: string; result: PackVerifyResult['result'] }

export function Dispense() {
  const stock = useLoad(() => api.listStock());
  const [token, setToken] = useState('');
  const [res, setRes] = useState<PresentationRequest | null>(null);
  const [packs, setPacks] = useState<ScannedPack[]>([]);
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('2.00');
  const [batchNo, setBatchNo] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [done, setDone] = useState<DispenseResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [packError, setPackError] = useState<unknown>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const reset = () => { setToken(''); setRes(null); setPacks([]); setQty(''); setBatchNo(''); setReviewed(false); setDone(null); setError(null); setPackError(null); setErrs({}); };

  const order = res?.result?.order;
  const d = res?.result?.disclosed ?? {};
  const limit = order ? Math.min(order.maxPerFill ?? 0, order.quantityLeft ?? 0) : 0;

  const onOrder = (t: string) => {
    try { const x = decodeQr(t); if (x.kind !== 'ord') throw new Error('Not an Order QR. Scan the QR on the prescription slip or in the patient’s vault.'); setToken((x.payload as OrdPayload).t); }
    catch (e) { setError(e); }
  };
  const onVerified = (r: PresentationRequest) => {
    setRes(r);
    const o = r.result?.order;
    if (o) setQty(String(Math.min(o.maxPerFill ?? 0, o.quantityLeft ?? 0)));
  };
  const onPack = async (t: string) => {
    setPackError(null);
    try {
      const v = await api.verifyPack({ qr: t, context: 'dispense' });
      if (!v.serial || !v.batch) throw new Error('Not a MediTrust pack');
      if (packs.some((p) => p.serial === v.serial)) return;
      setPacks([...packs, { qr: t, serial: v.serial, batchNo: v.batch.batchNo, brand: v.batch.brand, result: v.result }]);
      if (v.result === 'genuine' && !batchNo) setBatchNo(v.batch.batchNo);
    } catch (e) { setPackError(e instanceof MediTrustApiError && e.code === 'BATCH_NOT_RECEIVED' ? new Error(`${e.message} — do not sell it.`) : e); }
  };

  const dispense = async () => {
    const e: Record<string, string> = {};
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) e.qty = 'Enter how many units you are giving';
    else if (n > limit) e.qty = `At most ${limit} on this visit`;
    if (!/^\d+(\.\d{1,2})?$/.test(price)) e.price = 'Enter a price like 2 or 2.50';
    if (!batchNo) e.batch = 'Scan a pack or choose the batch you are giving';
    if (order?.prescriberReviewRequired && !reviewed) e.review = 'Confirm you reviewed the prescription';
    if (packs.some((p) => p.result !== 'genuine')) e.packs = 'Remove packs that are not genuine';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      const serials = packs.filter((p) => p.batchNo === batchNo).map((p) => p.serial);
      setDone(await api.createDispense({
        requestId: res!.requestId, quantity: n, pharmacistReviewedPrescriber: reviewed,
        lineItems: [{ name: `${String(d.drug_generic ?? 'Medicine')} ${String(d.strength ?? '')}`.trim(), qty: n, unitPrice: Number(price).toFixed(2), batchNo, ...(serials.length ? { serials } : {}) }],
      }));
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <Page title="Dispense" subtitle="Scan the Order QR. You see the medicine — never the diagnosis — and give only what is left on it.">
      {error ? <ErrorNotice error={error} /> : null}
      {!token && <Card title="1 · Scan the Order QR"><Scanner onScan={onOrder} label="From the prescription slip or the patient’s vault" /></Card>}
      {token && !res && <AskPatient api={api} purpose="dispense" orderToken={token} onDone={onVerified} onCancel={reset} />}
      {res && !done && (
        <>
          <VerificationView r={res} title={res.result?.pass ? 'Prescription verified' : 'Do not dispense'} />
          {res.result?.pass && order && (
            <>
              <Card title="Prescription" actions={<StatusBadge status={(order.quantityLeft ?? 0) > 0 ? 'active' : 'used_up'}>{order.quantityLeft} of {order.quantityTotal} left</StatusBadge>}>
                <KeyValue items={[
                  { label: 'Medicine', value: `${String(d.drug_generic ?? '')} ${String(d.strength ?? '')} ${String(d.form ?? '')}` },
                  { label: 'Dosage', value: String(d.dosage ?? '') },
                  { label: 'This visit', value: `up to ${limit}` },
                  { label: 'Patient', value: `${String(d.patient_name ?? '')} · ${String(d.age_band ?? '')}${d.weight_kg ? ` · ${String(d.weight_kg)} kg` : ''}` },
                  { label: 'Health ID', value: String(d.health_id ?? '—') },
                  { label: 'Prescriber', value: `${res.result.issuer.name} · licence ${order.doctorLicenceStatus}` },
                ]} />
              </Card>
              {order.prescriberReviewRequired && (
                <ResultBanner tone="warn" title="Doctor’s licence is no longer active" detail="This order was signed while the licence was active. Review it before dispensing.">
                  <label className="mt-row"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> I reviewed this prescription</label>
                  {errs.review && <p className="mt-error">{errs.review}</p>}
                </ResultBanner>
              )}
              <Card title="2 · Scan each pack you give">
                <div className="mt-stack">
                  <Scanner onScan={(t) => void onPack(t)} label="Scan the QR on the strip or bottle" pasteLabel="Or paste the pack code" />
                  {packError ? <ErrorNotice error={packError} /> : null}
                  {packs.length > 0 && (
                    <ul className="mt-list">
                      {packs.map((p) => (
                        <li key={p.serial} className="mt-list-item"><span>{p.brand} · <span className="mt-mono">{p.serial}</span></span><StatusBadge status={p.result} /></li>
                      ))}
                    </ul>
                  )}
                  {errs.packs && <p className="mt-error">{errs.packs}</p>}
                </div>
              </Card>
              <Card title="3 · Give and send the receipt">
                <div className="mt-stack">
                  <div className="mt-grid-2">
                    <TextField label="Units given" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} error={errs.qty} hint={`Max ${limit} now`} />
                    <TextField label="Price per unit (₹)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} error={errs.price} />
                    <label className="mt-field"><span className="mt-label">Batch</span>
                      <select className="mt-select" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} aria-invalid={errs.batch ? true : undefined}>
                        <option value="">Choose…</option>
                        {(stock.data ?? []).filter((s) => s.status === 'active').map((s) => <option key={s.batchNo} value={s.batchNo}>{s.batchNo} · {s.brand}</option>)}
                      </select>
                      {errs.batch && <span className="mt-error">{errs.batch}</span>}
                    </label>
                  </div>
                  <Row><Button loading={busy} onClick={() => void dispense()}>Dispense and send receipt</Button><Button variant="ghost" onClick={reset}>Cancel</Button></Row>
                </div>
              </Card>
            </>
          )}
          {!res.result?.pass && <Button variant="secondary" onClick={reset}>Scan another</Button>}
        </>
      )}
      {done && (
        <>
          <ResultBanner status={done.quantityLeft === 0 ? 'used_up' : 'verified'} title="Dispensed"
            detail={done.orderRevoked ? 'Nothing is left on this prescription. It is now used up for every pharmacy.' : `${done.quantityLeft} units left on this prescription.`} />
          <Card title="Receipt sent to the patient’s vault"><KeyValue items={[{ label: 'Batches', value: done.batchNos.join(', ') }, { label: 'Receipt', value: <span className="mt-mono">{done.receiptCredentialId}</span> }]} /></Card>
          <Button onClick={reset}>Next customer</Button>
        </>
      )}
    </Page>
  );
}
