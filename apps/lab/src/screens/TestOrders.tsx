import { useState } from 'react';
import { decodeQr, type OrdPayload, type PresentationRequest, type TestReportResult } from '@meditrust/shared';
import { AskPatient, Button, Card, ErrorNotice, KeyValue, Page, ResultBanner, Row, Scanner, TextAreaField, TextField, VerificationView } from '@meditrust/ui';
import { api } from '../api';

const toBase64 = (f: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''));
  r.onerror = () => reject(new Error('Could not read the file'));
  r.readAsDataURL(f);
});

export function TestOrders() {
  const [token, setToken] = useState('');
  const [res, setRes] = useState<PresentationRequest | null>(null);
  const [summary, setSummary] = useState('');
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState<TestReportResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const reset = () => { setToken(''); setRes(null); setSummary(''); setAmount(''); setFile(null); setDone(null); setError(null); setErrs({}); };

  const onScan = (t: string) => {
    try { const d = decodeQr(t); if (d.kind !== 'ord') throw new Error('Not an Order QR. Scan the QR on the test slip or in the patient’s vault.'); setToken((d.payload as OrdPayload).t); }
    catch (e) { setError(e); }
  };
  const tests = (res?.result?.disclosed.tests as string[] | undefined) ?? [];

  const issue = async () => {
    const e: Record<string, string> = {};
    if (!summary.trim()) e.summary = 'Enter the result summary';
    if (amount && !/^\d+(\.\d{1,2})?$/.test(amount)) e.amount = 'Enter an amount like 350 or 350.00';
    if (file && file.size > 1_400_000) e.file = 'Keep the PDF under 1.4 MB';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      setDone(await api.createTestReport({
        requestId: res!.requestId, tests, resultSummary: summary.trim(),
        ...(file ? { reportBase64: await toBase64(file) } : {}),
        ...(amount ? { totalAmount: Number(amount).toFixed(2), gstAmount: '0.00' } : {}),
      }));
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <Page title="Test orders" subtitle="Scan the Order QR. The patient shares only the tests — never the diagnosis or medicines.">
      {error ? <ErrorNotice error={error} /> : null}
      {!token && <Card title="Scan the Order QR"><Scanner onScan={onScan} label="From the patient’s test slip or vault" /></Card>}
      {token && !res && <AskPatient api={api} purpose="run-test" orderToken={token} onDone={setRes} onCancel={reset} />}
      {res && !done && (
        <>
          <VerificationView r={res} title={res.result?.pass ? 'Test order verified' : 'Order not accepted'} />
          {res.result?.pass && (
            <>
              <Card title="Order">
                <KeyValue items={[
                  { label: 'Patient', value: String(res.result.disclosed.patient_name ?? '') },
                  { label: 'Health ID', value: String(res.result.disclosed.health_id ?? '—') },
                  { label: 'Age band', value: String(res.result.disclosed.age_band ?? '') },
                  { label: 'Tests', value: tests.join(', ') },
                  { label: 'Notes', value: String(res.result.disclosed.test_notes ?? '—') },
                  { label: 'Ordered by', value: res.result.issuer.name },
                ]} />
              </Card>
              <Card title="Issue the signed report">
                <div className="mt-stack">
                  <TextAreaField label="Result summary (goes on the signed report)" value={summary} onChange={(e) => setSummary(e.target.value)} error={errs.summary} placeholder="Hb 12.8 g/dL; WBC 7,200/µL — within normal range" />
                  <label className="mt-field"><span className="mt-label">Full report PDF — attach it so the patient and their doctor can open it (encrypted; only the patient holds the key)</span>
                    <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                    {errs.file && <span className="mt-error">{errs.file}</span>}
                  </label>
                  <TextField label="Bill amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errs.amount} />
                  <Row><Button loading={busy} onClick={() => void issue()}>Issue report to patient</Button><Button variant="ghost" onClick={reset}>Cancel</Button></Row>
                </div>
              </Card>
            </>
          )}
          {!res.result?.pass && <Button variant="secondary" onClick={reset}>Scan another</Button>}
        </>
      )}
      {done && (
        <>
          <ResultBanner status="verified" title="Report issued" detail="Signed by your lab’s DID and delivered to the patient’s vault. The test order is now closed." />
          <Button onClick={reset}>Next patient</Button>
        </>
      )}
    </Page>
  );
}
