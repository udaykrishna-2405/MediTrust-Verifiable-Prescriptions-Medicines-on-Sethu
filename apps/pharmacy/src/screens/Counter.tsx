import { verifyWebUrl } from '@meditrust/shared';
import { Button, Card, Page, QrCode, useSession } from '@meditrust/ui';
import { VERIFY_WEB_URL } from '../env';

/** "Trusted by MediTrust" counter QR — patients scan it to see this pharmacy's live licence. */
export function Counter() {
  const { user } = useSession();
  return (
    <Page title="Trusted by MediTrust" subtitle="Print and place at your counter. Patients scan it before sharing anything.">
      <Card>
        <div className="mt-stack" style={{ alignItems: 'center' }}>
          <QrCode value={verifyWebUrl(VERIFY_WEB_URL, 'org', { v: 1, did: user.did! })} size={260} caption={`${user.orgName ?? user.displayName} · scan to check our licence`} />
          <Button variant="secondary" className="mt-no-print" onClick={() => window.print()}>Print</Button>
        </div>
      </Card>
    </Page>
  );
}
