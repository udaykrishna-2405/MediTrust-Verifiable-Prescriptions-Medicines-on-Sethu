import { useState } from 'react';
import { decodeQr, type PatPayload, type PresentationRequest, type RecPayload, type RecordVerifyResult } from '@meditrust/shared';
import { AskPatient, Button, ResultBanner, Row, decryptReport, Card, ErrorNotice, KeyValue, LicenceCheckView, Page, RecordVerifyView, Scanner, Spinner, VerificationView, useLoad } from '@meditrust/ui';
import { api } from '../api';

/** Ask a patient to share a lab report or receipt (purpose report-to-doctor). */
export function Reports() {
  const [did, setDid] = useState('');
  const [res, setRes] = useState<PresentationRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [paper, setPaper] = useState<RecordVerifyResult | null>(null);
  const [recTok, setRecTok] = useState('');
  const [askPdf, setAskPdf] = useState(false);
  const [pdf, setPdf] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const reset = () => { setDid(''); setRes(null); setError(null); setPaper(null); setPdf(null); setRecTok(''); setAskPdf(false); };
  const openPdf = async () => {
    const rep = res?.result?.report;
    if (!rep) return;
    setOpening(true); setError(null);
    try {
      const f = await api.getFile({ ref: rep.ref });
      setPdf(URL.createObjectURL(await decryptReport(f.ciphertextBase64, rep.key, rep.sha256)));
    } catch (e) { setError(e); } finally { setOpening(false); }
  };
  const onScan = async (t: string) => {
    setError(null);
    try {
      const d = decodeQr(t);
      if (d.kind === 'pat') setDid((d.payload as PatPayload).did);
      else if (d.kind === 'rec') { const t = (d.payload as RecPayload).t; setRecTok(t); setPaper(await api.verifyRecordQr({ token: t })); }
      else throw new Error('Scan the patient’s ID QR, or the QR printed on a lab report.');
    } catch (e) { setError(e); }
  };
  return (
    <Page title="Patient reports" subtitle="See a lab report or what was dispensed — only what the patient chooses to share, verified on Sethu.">
      {error ? <ErrorNotice error={error} /> : null}
      {paper && !askPdf && !res && (
        <>
          <Card title="Printed report check"><RecordVerifyView r={paper} /></Card>
          <Row>
            {paper.outcome !== 'invalid' && paper.reportSha256 && <Button onClick={() => setAskPdf(true)}>Ask the patient for the PDF</Button>}
            <Button variant="secondary" onClick={reset}>Scan another</Button>
          </Row>
          {paper.reportSha256 && <p className="mt-hint">The PDF is encrypted and only the patient holds the key. They approve in their vault, then you can open it here.</p>}
        </>
      )}
      {askPdf && recTok && !res && <AskPatient api={api} purpose="report-to-doctor" recordToken={recTok} onDone={setRes} onCancel={reset} />}
      {!did && !paper && !res && <Card title="Scan the patient’s ID QR or a printed lab report"><Scanner onScan={(t) => void onScan(t)} label="Patient ID QR, or the QR on a printed lab report or receipt" /></Card>}
      {did && !res && <AskPatient api={api} purpose="report-to-doctor" patientDid={did} onDone={setRes} onCancel={reset} />}
      {res && (
        <>
          <VerificationView r={res} title={res.result?.pass ? 'Report verified' : 'Not verified'} />
          {res.result?.pass && <IssuerLicence did={res.result.issuer.did} />}
          {res.result?.pass && (
            <Card title={`From ${res.result.issuer.name}`}>
              <KeyValue items={Object.entries(res.result.disclosed)
                .filter(([k]) => !['record_id', 'report_ref', 'report_sha256'].includes(k))
                .map(([k, v]) => ({ label: k.replace(/_/g, ' '), value: Array.isArray(v) ? v.join(', ') : String(v) }))} />
            </Card>
          )}
          {res.result?.pass && res.result.report && (
            <Card title="Report file">
              <Row>
                <Button loading={opening} onClick={() => void openPdf()}>Decrypt and open PDF</Button>
                {pdf && <a className="mt-btn mt-btn-secondary" href={pdf} download={`lab-report-${res.result.credentialId.slice(-6)}.pdf`}>Download</a>}
                {pdf && <a className="mt-btn mt-btn-secondary" href={pdf} target="_blank" rel="noreferrer">Open in new tab</a>}
              </Row>
              {pdf && <><ResultBanner status="verified" title="File matches the lab’s signature" detail="The PDF’s fingerprint matches the one the lab signed on Sethu." /><iframe title="Lab report" src={pdf} style={{ width: '100%', height: 560, border: 0 }} /></>}
            </Card>
          )}
          {res.result?.pass && !res.result.report && res.result.disclosed.tests !== undefined && (
            <Card title="Report file"><p className="mt-hint">No PDF came with this report — either the lab did not attach one, or the patient chose not to share it. The verified result summary above is the signed report.</p></Card>
          )}
          <Button variant="secondary" onClick={reset}>Another patient</Button>
        </>
      )}
    </Page>
  );
}

/** Trust triangle #4 inside the report flow: the issuing lab's (or pharmacy's) licence, live on Sethu. */
function IssuerLicence({ did }: { did: string }) {
  const lic = useLoad(() => api.checkLicence({ did }), [did]);
  return (
    <Card title="Issuer’s licence (live on Sethu)">
      {lic.loading ? <Spinner label="Checking the licence" /> : lic.error ? <ErrorNotice error={lic.error} /> : lic.data && <LicenceCheckView c={lic.data} />}
    </Card>
  );
}
