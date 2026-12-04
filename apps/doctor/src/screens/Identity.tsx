import { verifyWebUrl } from '@meditrust/shared';
import { Button, Card, Page, QrCode, useSession } from '@meditrust/ui';
import { VERIFY_WEB_URL } from '../env';
import { LiveChecks } from './LiveChecks';

export function Identity() {
  const { user } = useSession();
  const url = verifyWebUrl(VERIFY_WEB_URL, 'doc', { v: 1, did: user.did! });
  return (
    <Page title="My Doctor QR" subtitle="Permanent. Put it on your door, desk or badge. Patients scan it to see your live licence status.">
      <LiveChecks />
      <Card>
        <div className="mt-stack" style={{ alignItems: 'center' }}>
          <QrCode value={url} size={260} caption={`${user.displayName} · scan to check my licence`} />
          <p className="mt-hint">When a patient taps “Confirm in person”, a request appears above. Approve it only if the codes match.</p>
          <Button variant="secondary" className="mt-no-print" onClick={() => window.print()}>Print</Button>
        </div>
      </Card>
    </Page>
  );
}
