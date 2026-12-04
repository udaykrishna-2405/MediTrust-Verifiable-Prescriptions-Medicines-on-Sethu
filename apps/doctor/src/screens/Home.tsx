import { Button, Card, ErrorNotice, KeyValue, Page, ResultBanner, Row, Spinner, StatusBadge, fmtDate, useLoad, useSession } from '@meditrust/ui';
import { MediTrustApiError } from '@meditrust/shared';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { LiveChecks } from './LiveChecks';

export function Home() {
  const { user } = useSession();
  const nav = useNavigate();
  const lic = useLoad(() => api.getMyLicence());
  const orders = useLoad(() => api.listMyOrders());
  const missing = lic.error instanceof MediTrustApiError && lic.error.code === 'LICENCE_MISSING';
  const active = lic.data?.status === 'active';
  return (
    <Page title={`Welcome, ${user.displayName}`} subtitle="Every order you issue is signed by your own DID and approved with your passkey."
      actions={<Button onClick={() => nav('/consult')} disabled={!active}>New consultation</Button>}>
      <LiveChecks />
      {lic.loading ? <Spinner /> : missing ? <ResultBanner tone="bad" title="No licence on your DID" detail="Ask the regulator to issue your licence before you can write orders." />
        : lic.error ? <ErrorNotice error={lic.error} /> : lic.data && (
          <>
            {!active && <ResultBanner status={lic.data.status} title={`Your licence is ${lic.data.status}`} detail={`${lic.data.statusReason ?? 'Contact the regulator.'} You cannot issue new orders.`} />}
            <Card title="My licence" actions={<StatusBadge status={lic.data.status} />}>
              <KeyValue items={[
                { label: 'Name', value: lic.data.holderName },
                { label: 'Registration no.', value: lic.data.licenceNo },
                { label: 'Authority', value: lic.data.authority },
                { label: 'Valid until', value: fmtDate(lic.data.validUntil) },
                { label: 'Issued by', value: <>Demo regulator <span className="mt-hint">({lic.data.registerSource})</span></> },
                { label: 'My DID', value: <span className="mt-mono">{user.did}</span> },
                { label: 'Passkey', value: user.hasPasskey ? 'Set up on this account' : 'Not set up' },
              ]} />
            </Card>
          </>
        )}
      <Card title="Recent orders" actions={<Button size="sm" variant="ghost" onClick={() => nav('/history')}>See all</Button>}>
        {orders.loading ? <Spinner /> : orders.data?.length ? (
          <ul className="mt-list">
            {orders.data.slice(0, 5).map((o) => (
              <li key={o.orderId} className="mt-list-item">
                <span>{o.title}{o.quantityTotal !== undefined && <span className="mt-hint"> · {o.quantityTotal - (o.quantityLeft ?? 0)} of {o.quantityTotal} given</span>}</span>
                <StatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        ) : <p className="mt-hint">No orders yet.</p>}
      </Card>
      <Row><Button variant="secondary" onClick={() => nav('/identity')}>Show my Doctor QR</Button></Row>
    </Page>
  );
}
