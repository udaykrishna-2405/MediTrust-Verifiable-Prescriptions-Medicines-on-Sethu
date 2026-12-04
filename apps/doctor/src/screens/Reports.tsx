import { useState } from 'react';
import { decodeQr, type PatPayload, type PresentationRequest, type RecPayload, type RecordVerifyResult } from '@meditrust/shared';
import { AskPatient, Button, Card, ErrorNotice, KeyValue, Page, RecordVerifyView, Scanner, VerificationView } from '@meditrust/ui';
import { api } from '../api';

/** Ask a patient to share a lab report or receipt (purpose report-to-doctor). */
export function Reports() {
  const [did, setDid] = useState('');
  const [res, setRes] = useState<PresentationRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [paper, setPaper] = useState<RecordVerifyResult | null>(null);
  const reset = () => { setDid(''); setRes(null); setError(null); setPaper(null); };
  const onScan = async (t: string) => {
    setError(null);
    try {
      const d = decodeQr(t);
      if (d.kind === 'pat') setDid((d.payload as PatPayload).did);
      else if (d.kind === 'rec') setPaper(await api.verifyRecordQr({ token: (d.payload as RecPayload).t }));
      else throw new Error('Scan the patient’s ID QR, or the QR printed on a lab report.');
    } catch (e) { setError(e); }
  };
  return (
    <Page title="Patient reports" subtitle="See a lab report or what was dispensed — only what the patient chooses to share, verified on Sethu.">
      {error ? <ErrorNotice error={error} /> : null}
      {paper && <><Card title="Printed report check"><RecordVerifyView r={paper} /></Card><Button variant="secondary" onClick={reset}>Scan another</Button></>}
      {!did && !paper && <Card title="Scan the patient’s ID QR or a printed lab report"><Scanner onScan={(t) => void onScan(t)} label="Patient ID QR, or the QR on a printed lab report or receipt" /></Card>}
      {did && !res && <AskPatient api={api} purpose="report-to-doctor" patientDid={did} onDone={setRes} onCancel={reset} />}
      {res && (
        <>
          <VerificationView r={res} title={res.result?.pass ? 'Report verified' : 'Not verified'} />
          {res.result?.pass && (
            <Card title={`From ${res.result.issuer.name}`}>
              <KeyValue items={Object.entries(res.result.disclosed)
                .filter(([k]) => !['record_id', 'report_ref', 'report_sha256'].includes(k))
                .map(([k, v]) => ({ label: k.replace(/_/g, ' '), value: Array.isArray(v) ? v.join(', ') : String(v) }))} />
            </Card>
          )}
          <Button variant="secondary" onClick={reset}>Another patient</Button>
        </>
      )}
    </Page>
  );
}
