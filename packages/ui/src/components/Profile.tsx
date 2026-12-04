/** Profile — the same page in every signed-in app: who you are and your DID. */
import type { ApiClient } from '@meditrust/shared';
import { Button } from './Button';
import { Card } from './Card';
import { KeyValue } from './Data';
import { Page, Row } from './Page';
import { useSession } from './Session';

const ROLE_LABEL: Record<string, string> = {
  patient: 'Patient', doctor: 'Doctor', lab: 'Lab', pharmacist: 'Pharmacy', manufacturer: 'Manufacturer', regulator: 'Government (health regulator)',
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function ProfilePage(_props: { api?: ApiClient }) {
  const { user, signOut } = useSession();
  return (
    <Page title="Profile" subtitle="Your account on MediTrust. Credentials about you live on Sethu under your DID.">
      <Card title="Account">
        <KeyValue items={[
          { label: 'Name', value: user.displayName },
          ...(user.orgName ? [{ label: 'Organisation', value: user.orgName }] : []),
          { label: 'Role', value: ROLE_LABEL[user.role] ?? user.role },
          ...(user.did ? [{ label: 'DID', value: <span className="mt-mono">{user.did}</span> }] : []),
        ]} />
      </Card>
      <Row><Button variant="ghost" onClick={signOut}>Sign out</Button></Row>
    </Page>
  );
}
