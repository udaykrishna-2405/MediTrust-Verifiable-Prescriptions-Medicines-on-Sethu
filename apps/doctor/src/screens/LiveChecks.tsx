import { useState } from 'react';
import { approveWithPasskey, Button, Card, ErrorNotice, PasskeySetup, passkeyOptions, Row, useLoad, useSession } from '@meditrust/ui';
import { useEffect } from 'react';
import { api } from '../api';

/** Live "Confirm in person" checks waiting for this doctor (from the Doctor Identity QR). */
export function LiveChecks() {
  const { user } = useSession();
  const { data, reload } = useLoad(() => api.listPendingDoctorChecks());
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { const t = setInterval(() => void reload(), 3000); return () => clearInterval(t); }, [reload]);
  if (!data?.length) return null;
  const answer = async (checkId: string, allow: boolean, c?: { challenge: string; rpId: string; allowCredentials: string[] }) => {
    setBusy(checkId); setError(null);
    try {
      await api.respondDoctorCheck({ checkId }, allow && c ? { allow, passkeyAssertion: await approveWithPasskey(passkeyOptions(c.challenge, c.rpId, c.allowCredentials)) } : { allow: false });
      await reload();
    } catch (e) { setError(e); } finally { setBusy(''); }
  };
  return (
    <Card title="Someone is checking your licence right now">
      {!user.hasPasskey && <><p className="mt-hint">Approving needs your passkey — set it up first.</p><PasskeySetup api={api} compact /></>}
      {error ? <ErrorNotice error={error} /> : null}
      {data.map((c) => (
        <div key={c.checkId} className="mt-stack">
          <p>Approve only if the code on their screen is:</p>
          <div className="mt-big-code">{c.matchCode}</div>
          <Row>
            <Button loading={busy === c.checkId} onClick={() => void answer(c.checkId, true, c)}>Approve with passkey</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => void answer(c.checkId, false)}>Decline</Button>
          </Row>
        </div>
      ))}
    </Card>
  );
}
