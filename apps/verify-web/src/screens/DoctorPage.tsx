import { useState } from 'react';
import type { DoctorCheck } from '@meditrust/shared';
import { Button, Card, DoctorProfileView, ErrorNotice, Page, ResultBanner, Row, Spinner, usePoll, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Report } from './Report';
import { usePayload } from './util';

/**
 * Doctor Identity QR. The profile proves the licence; "Confirm in person" asks the doctor to approve
 * the same match code from their own signed-in account, so a stolen QR cannot pass.
 */
export function DoctorPage() {
  const { payload, error } = usePayload('doc');
  const p = useLoad(() => (payload ? api.getDoctorProfile({ doctorDid: payload.did }) : Promise.reject(error)), [payload?.did]);
  const [pending, setPending] = useState<{ checkId: string; matchCode: string } | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const poll = usePoll<DoctorCheck>(pending ? () => api.getDoctorCheck({ checkId: pending.checkId }) : null, (c) => c.status !== 'pending', 1500, 3 * 60_000);
  const status = poll.value?.status;
  const start = async () => {
    setErr(null);
    try { setPending(await api.startDoctorCheck({ doctorDid: payload!.did })); } catch (x) { setErr(x); }
  };
  return (
    <Page title="Doctor">
      {error || p.error || err ? <ErrorNotice error={error ?? p.error ?? err} /> : null}
      {p.loading && payload ? <Spinner label="Checking the licence on Sethu" /> : p.data && (
        <>
          <Card><DoctorProfileView p={p.data} confirmed={status === 'verified'} /></Card>
          {p.data.licence.status === 'active' && (
            <Card title="Confirm in person">
              {!pending ? (
                <Row><Button onClick={() => void start()}>Start live check</Button></Row>
              ) : status === 'verified' ? (
                <ResultBanner status="verified" title="This is the licensed doctor" detail="They approved this check from the signed-in account bound to this licence." />
              ) : status && status !== 'pending' ? (
                <><ResultBanner status={status} detail="Do not treat this person as the doctor on this licence." /><Row><Button variant="secondary" onClick={() => setPending(null)}>Try again</Button></Row></>
              ) : (
                <div className="mt-stack">
                  <p>Ask the doctor to open <strong>Live checks</strong> in their MediTrust app and approve this code:</p>
                  <div className="mt-big-code" aria-label="Match code">{pending.matchCode}</div>
                  <Spinner label="Waiting for the doctor" />
                </div>
              )}
            </Card>
          )}
          <Card><Report kind="doctor" refId={payload!.did} /></Card>
        </>
      )}
    </Page>
  );
}
