import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, ErrorNotice, KeyValue, Page, QrCode, ResultBanner, Row, Spinner, StatusBadge, fmtDateTime, humanize, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';
import { decryptReport, kindOf, stateOf, titleOf } from './kinds';

const HIDDEN = new Set(['content_salt', 'report_ref', 'report_sha256']);
const show = (v: unknown) => Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);

export function CredentialDetail() {
  const { id } = useParams();
  const { data, loading, error } = useLoad(() => api.getVaultCredentials(), [id]);
  const [pdf, setPdf] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <Page title="Credential"><Spinner /></Page>;
  const c = data?.find((x) => x.credentialId === id);
  if (!c) return <Page title="Not found">{error ? <ErrorNotice error={error} /> : <p>This credential is not in your vault. <Link href="/">Back to wallet</Link></p>}</Page>;
  const k = kindOf(c);
  const openReport = async () => {
    setBusy(true); setErr(null);
    try {
      const f = await api.getFile({ ref: c.report!.ref });
      setPdf(URL.createObjectURL(await decryptReport(f.ciphertextBase64, c.report!.key, c.report!.sha256)));
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <Page title={titleOf(c)} subtitle={`From ${c.issuerName}`} actions={<Link href="/">Back</Link>}>
      {err ? <ErrorNotice error={err} /> : null}
      {stateOf(c).detail && <ResultBanner status={stateOf(c).status} title={stateOf(c).label} detail={stateOf(c).detail} />}
      {k === 'order' && c.verifyUrl && !['used_up', 'cancelled', 'expired'].includes(c.orderState ?? '') && (
        <Card title="Show at the pharmacy or lab"><QrCode value={c.verifyUrl} caption="They scan this, then ask your vault for the details. The QR itself shows no medical details." /><Row><Link href={`/print/${String(c.claims.order_id)}`}>Print prescription</Link></Row></Card>
      )}
      {k === 'report' && c.report && (
        <Card title="Report file">
          <Row><Button loading={busy} onClick={() => void openReport()}>Decrypt and open PDF</Button>{pdf && <a className="mt-btn mt-btn-secondary" href={pdf} download={`report-${c.credentialId.slice(-6)}.pdf`}>Download</a>}</Row>
          {pdf && <><ResultBanner status="verified" title="File matches the lab’s signature" /><iframe title="Lab report" src={pdf} style={{ width: '100%', height: 480, border: 0 }} /></>}
        </Card>
      )}
      {k === 'report' && !c.report && (
        <Card title="Report file"><p className="mt-hint">The lab did not attach a PDF to this report. The signed result summary below is the report. Ask the lab to re-issue it with the PDF if you need the full file.</p></Card>
      )}
      {k !== 'order' && c.verifyUrl && (
        <Card title="Verify this record"><QrCode value={c.verifyUrl} caption="Your doctor or pharmacy can scan this to check it is genuine and not withdrawn." /></Card>
      )}
      <Card title="What it says">
        <KeyValue items={Object.entries(c.claims).filter(([n]) => !HIDDEN.has(n)).map(([n, v]) => ({ label: humanize(n), value: show(v) }))} />
      </Card>
      <Card title="Proof">
        <KeyValue items={[
          { label: 'Issuer', value: <>{c.issuerName}<div className="mt-hint mt-mono">{c.issuerDid}</div></> },
          { label: 'Type', value: c.credentialType },
          { label: 'Status (live)', value: <StatusBadge status={stateOf(c).status}>{stateOf(c).label}</StatusBadge> },
          { label: 'Received', value: fmtDateTime(c.receivedAt) },
          { label: 'Credential id', value: <span className="mt-mono">{c.credentialId}</span> },
        ]} />
      </Card>
    </Page>
  );
}
