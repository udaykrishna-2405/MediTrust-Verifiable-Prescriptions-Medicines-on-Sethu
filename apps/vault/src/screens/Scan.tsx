import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { decodeQr, verifyWebUrl, type DocPayload, type DoctorProfile, type LicenceCheck, type OrdPayload, type OrderVerifyResult, type OrgPayload, type PackVerifyResult, type ReqPayload } from '@meditrust/shared';
import { Button, Card, DoctorProfileView, ErrorNotice, LicenceCheckView, OrderVerifyView, PackResultView, Page, Row, Scanner, Spinner } from '@meditrust/ui';
import { api } from '../api';
import { VERIFY_WEB_URL } from '../env';

type Result =
  | { kind: 'org'; v: LicenceCheck } | { kind: 'doc'; v: DoctorProfile; did: string }
  | { kind: 'pack'; v: PackVerifyResult } | { kind: 'ord'; v: OrderVerifyResult };

/** One scanner for everything: a request from a doctor/pharmacy/lab, a counter, a Doctor QR, a medicine pack, an order. */
export function Scan() {
  const nav = useNavigate();
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const onScan = async (text: string) => {
    setErr(null); setRes(null); setBusy(true);
    try {
      const { kind, payload } = decodeQr(text);
      if (kind === 'req') { nav(`/share/${(payload as ReqPayload).rid}`); return; }
      if (kind === 'org') setRes({ kind, v: await api.checkLicence({ did: (payload as OrgPayload).did }) });
      else if (kind === 'doc') { const did = (payload as DocPayload).did; setRes({ kind, did, v: await api.getDoctorProfile({ doctorDid: did }) }); }
      else if (kind === 'pack') setRes({ kind, v: await api.verifyPack({ qr: text, context: 'public' }) });
      else if (kind === 'ord') setRes({ kind, v: await api.verifyOrderQr({ orderToken: (payload as OrdPayload).t }) });
      else throw new Error('That is a patient’s health ID QR — it is for doctors to scan.');
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <Page title="Scan" subtitle="Check a pharmacy or lab counter, a doctor, a medicine pack — or answer a request.">
      {err ? <ErrorNotice error={err} /> : null}
      {!res && <Card><Scanner onScan={(t) => void onScan(t)} /></Card>}
      {busy && <Spinner label="Checking on Sethu" />}
      {res && (
        <Card>
          {res.kind === 'org' && <LicenceCheckView c={res.v} />}
          {res.kind === 'doc' && <><DoctorProfileView p={res.v} /><Row><a className="mt-btn mt-btn-secondary" href={verifyWebUrl(VERIFY_WEB_URL, 'doc', { v: 1, did: res.did })} target="_blank" rel="noreferrer">Confirm in person (live check)</a></Row></>}
          {res.kind === 'pack' && <PackResultView r={res.v} />}
          {res.kind === 'ord' && <OrderVerifyView r={res.v} />}
          <Row><Button variant="ghost" onClick={() => setRes(null)}>Scan another</Button></Row>
        </Card>
      )}
    </Page>
  );
}
