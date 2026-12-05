/**
 * Verifier side of a presentation: create the request (routed to the patient's vault inbox by a
 * scanned Order QR or patient ID QR, or shown as a QR for the patient to scan), wait for the
 * patient's answer, then hand back the verified result. Used by doctor, lab and pharmacy apps.
 */
import { useEffect, useRef, useState } from 'react';
import type { ApiClient, PresentationRequest, Purpose } from '@meditrust/shared';
import { DISCLOSURE } from '@meditrust/shared';
import { Button } from './Button';
import { Card } from './Card';
import { CheckList, ResultBanner } from './Status';
import { ErrorNotice } from './ErrorNotice';
import { QrCode, Spinner } from './Data';
import { usePoll } from '../hooks';

export interface AskPatientProps {
  api: Pick<ApiClient, 'createPresentationRequest' | 'getPresentationRequest'>;
  purpose: Purpose;
  orderToken?: string;
  patientDid?: string;
  recordToken?: string;
  onDone: (r: PresentationRequest) => void;
  onCancel?: () => void;
}

// Identical requests started within a few seconds share one call (React StrictMode runs effects
// twice in development; a double render must not send the patient two requests).
const inFlight = new Map<string, { at: number; p: Promise<PresentationRequest> }>();
function createOnce(api: AskPatientProps['api'], body: Parameters<AskPatientProps['api']['createPresentationRequest']>[0]) {
  const key = JSON.stringify(body);
  const hit = inFlight.get(key);
  if (hit && Date.now() - hit.at < 5000) return hit.p;
  const p = api.createPresentationRequest(body);
  inFlight.set(key, { at: Date.now(), p });
  p.catch(() => inFlight.delete(key));
  return p;
}

export function AskPatient({ api, purpose, orderToken, patientDid, recordToken, onDone, onCancel }: AskPatientProps) {
  const [req, setReq] = useState<PresentationRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let live = true;
    createOnce(api, { purpose, ...(orderToken ? { orderToken } : {}), ...(patientDid ? { patientDid } : {}), ...(recordToken ? { recordToken } : {}) })
      .then((r) => { if (live) setReq(r); }).catch((e) => { if (live) setError(e); });
    return () => { live = false; };
  }, [api, purpose, orderToken, patientDid, recordToken]);
  const poll = usePoll(req ? () => api.getPresentationRequest({ requestId: req.requestId }) : null, (r) => r.status !== 'pending' && r.status !== 'responded');
  const cur = poll.value;
  const doneRef = useRef(false);
  useEffect(() => { if (!doneRef.current && cur && (cur.status === 'verified' || cur.status === 'failed')) { doneRef.current = true; onDone(cur); } }, [cur, onDone]);

  if (error) {
    const code = (error as { code?: string }).code ?? '';
    if (['ORDER_USED_UP', 'TEST_ALREADY_REPORTED', 'ORDER_CANCELLED', 'ORDER_EXPIRED', 'WRONG_ORDER_TYPE', 'ORDER_TOKEN_INVALID'].includes(code)) {
      return (
        <ResultBanner tone="bad" title={code === 'TEST_ALREADY_REPORTED' ? 'Test already completed' : code === 'ORDER_USED_UP' ? 'Prescription used up' : code === 'ORDER_CANCELLED' ? 'Cancelled by the doctor' : code === 'ORDER_EXPIRED' ? 'Prescription expired' : code === 'WRONG_ORDER_TYPE' ? 'Wrong place for this order' : 'Order not accepted'}
          detail={`${(error as Error).message}${['ORDER_USED_UP', 'ORDER_EXPIRED', 'ORDER_CANCELLED'].includes(code) ? '. Ask the patient to visit their doctor for a new prescription.' : ''}`}>
          {onCancel && <Button variant="secondary" onClick={onCancel}>Scan another</Button>}
        </ResultBanner>
      );
    }
    return <ErrorNotice error={error} />;
  }
  if (!req) return <Spinner label="Creating request" />;
  if (cur?.status === 'expired') return <ResultBanner tone="bad" title="Request expired" detail="The patient did not answer in time. Try again.">{onCancel && <Button variant="secondary" onClick={onCancel}>Back</Button>}</ResultBanner>;
  const routed = !!(orderToken || patientDid);
  return (
    <Card title="Waiting for the patient">
      <div className="mt-stack">
        <p>{routed ? 'The request is in the patient’s MediTrust vault. Ask them to open Requests and approve.' : 'Ask the patient to scan this code with their MediTrust vault.'}</p>
        {!routed && req.qr && <QrCode value={req.qr} caption="Valid for 2 minutes" />}
        <p className="mt-hint">They will see exactly what you receive: {DISCLOSURE[purpose].disclose.join(', ').replace(/_/g, ' ')}.</p>
        <Spinner label="Waiting" />
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </Card>
  );
}

/** Shows a finished verification: green/red banner and the checklist. */
export function VerificationView({ r, title }: { r: PresentationRequest; title?: string }) {
  const res = r.result;
  if (!res) return <ResultBanner tone="bad" title="No result" />;
  return (
    <div className="mt-stack">
      <ResultBanner status={res.pass ? 'verified' : 'failed'} title={title ?? (res.pass ? 'Verified on Sethu' : 'Not accepted')}
        detail={res.pass ? `Issued by ${res.issuer.name}` : res.errorCode ? res.errorCode.replace(/_/g, ' ').toLowerCase() : undefined} />
      <Card title="Checks"><CheckList checks={res.checks} /></Card>
    </div>
  );
}
