import { useState } from 'react';
import { decodeQr, type LicenceCheck, type OrgPayload } from '@meditrust/shared';
import { Button, Card, ErrorNotice, LicenceCheckView, Page, ResultBanner, Row, Scanner, Spinner } from '@meditrust/ui';
import { api } from '../api';

/**
 * Trust triangle #4 — Government → Labs licence → Doctor verifies.
 * Before sending a patient to a lab (or trusting its report), the doctor scans the lab's counter QR
 * and sees its licence live on Sethu: active, suspended or revoked.
 */
export function Labs() {
  const [res, setRes] = useState<LicenceCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const onScan = async (text: string) => {
    setErr(null); setRes(null); setBusy(true);
    try {
      const { kind, payload } = decodeQr(text);
      if (kind !== 'org') throw new Error('Scan the lab’s counter QR (“scan to check our licence”).');
      setRes(await api.checkLicence({ did: (payload as OrgPayload).did }));
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const notLab = res && res.found && res.licenceType && res.licenceType !== 'lab';
  return (
    <Page title="Check a lab" subtitle="Scan the lab’s counter QR to see its licence live on Sethu before you send a patient there or rely on its report.">
      {err ? <ErrorNotice error={err} /> : null}
      {!res && (
        <Card title="Scan the lab’s counter QR">
          {busy ? <Spinner label="Checking on Sethu" /> : <Scanner onScan={(t) => void onScan(t)} label="Lab counter QR" />}
        </Card>
      )}
      {res && (
        <>
          {notLab && <ResultBanner tone="warn" title="This is not a lab" detail={`This QR belongs to a licensed ${res.licenceType}, not a diagnostic lab.`} />}
          <Card title="Lab licence"><LicenceCheckView c={res} /></Card>
          <Row><Button variant="secondary" onClick={() => { setRes(null); setErr(null); }}>Check another lab</Button></Row>
        </>
      )}
    </Page>
  );
}
