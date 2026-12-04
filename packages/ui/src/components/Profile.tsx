/**
 * Profile — the same page in every signed-in app: who you are, your DID, and your passkey.
 * Anyone who skipped the passkey at sign-in can add one here (doctors need one to sign).
 */
import { useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import type { ApiClient } from '@meditrust/shared';
import { Button } from './Button';
import { Card } from './Card';
import { KeyValue } from './Data';
import { ErrorNotice } from './ErrorNotice';
import { Page, Row } from './Page';
import { ResultBanner, StatusBadge } from './Status';
import { useSession } from './Session';

const ROLE_LABEL: Record<string, string> = {
  patient: 'Patient', doctor: 'Doctor', lab: 'Lab', pharmacist: 'Pharmacy', manufacturer: 'Manufacturer', regulator: 'Government (demo regulator)',
};
const SIGNING_ROLES = new Set(['doctor', 'regulator']);

/** "Set up passkey" button + result; reused on screens that need a passkey (e.g. signing an order). */
export function PasskeySetup({ api, compact }: { api: ApiClient; compact?: boolean }) {
  const { user, setUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  const add = async () => {
    setBusy(true); setErr(null);
    try {
      const s = await api.startPasskeySetup();
      const attestation = await startRegistration({ optionsJSON: s.webauthnOptions as never });
      setUser(await api.addPasskey({ pendingToken: s.pendingToken, attestation: attestation as never }));
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error && e.name === 'NotAllowedError' ? new Error('Passkey setup was cancelled or timed out — try again.') : e);
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-stack">
      {err ? <ErrorNotice error={err} /> : null}
      {done && <ResultBanner status="verified" title="Passkey added" detail="Next time, sign in and approve with your fingerprint, face or screen lock." />}
      {!compact && !user.hasPasskey && !done && (
        <ResultBanner tone={SIGNING_ROLES.has(user.role) ? 'warn' : 'info'} title="No passkey yet"
          detail={SIGNING_ROLES.has(user.role)
            ? 'You need a passkey to sign prescriptions and approve live checks. It takes a few seconds.'
            : 'A passkey makes sign-in faster and safer than a password alone.'} />
      )}
      <Row>
        <Button loading={busy} variant={user.hasPasskey ? 'secondary' : 'primary'} onClick={() => void add()}>
          {user.hasPasskey ? 'Add a passkey on this device' : 'Set up passkey'}
        </Button>
      </Row>
    </div>
  );
}

export function ProfilePage({ api }: { api: ApiClient }) {
  const { user, signOut } = useSession();
  return (
    <Page title="Profile" subtitle="Your account on MediTrust. Credentials about you live on Sethu under your DID.">
      <Card title="Account">
        <KeyValue items={[
          { label: 'Name', value: user.displayName },
          ...(user.orgName ? [{ label: 'Organisation', value: user.orgName }] : []),
          { label: 'Role', value: ROLE_LABEL[user.role] ?? user.role },
          ...(user.did ? [{ label: 'DID', value: <span className="mt-mono">{user.did}</span> }] : []),
          { label: 'Passkey', value: <StatusBadge status={user.hasPasskey ? 'active' : 'pending'}>{user.hasPasskey ? 'Set up' : 'Not set up'}</StatusBadge> },
        ]} />
      </Card>
      <Card title="Passkey">
        <PasskeySetup api={api} />
      </Card>
      <Row><Button variant="ghost" onClick={signOut}>Sign out</Button></Row>
    </Page>
  );
}
