import { useState } from 'react';
import { decodeQr, type PatPayload, type PresentationRequest } from '@meditrust/shared';
import { AskPatient, Button, Card, ErrorNotice, KeyValue, Page, Scanner, VerificationView } from '@meditrust/ui';
import { api } from '../api';

/** Ask a patient to share a lab report or receipt (purpose report-to-doctor). */
export function Reports() {
  const [did, setDid] = useState('');
  const [res, setRes] = useState<PresentationRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  const reset = () => { setDid(''); setRes(null); setError(null); };
  return (
    <Page title="Patient reports" subtitle="See a lab report or what was dispensed — only what the patient chooses to share, verified on Sethu.">
      {error ? <ErrorNotice error={error} /> : null}
      {!did && <Card title="Scan the patient’s ID QR"><Scanner onScan={(t) => { try { const d = decodeQr(t); if (d.kind !== 'pat') throw new Error('Not a patient ID QR'); setDid((d.payload as PatPayload).did); } catch (e) { setError(e); } }} /></Card>}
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
