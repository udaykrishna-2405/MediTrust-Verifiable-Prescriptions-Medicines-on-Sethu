import { useState } from 'react';
import { Button, Card, ErrorNotice, KeyValue, Page, ResultBanner, Row, Spinner, StatusBadge, TextField, fmtDate, useLoad, useSession } from '@meditrust/ui';
import { MediTrustApiError } from '@meditrust/shared';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { LiveChecks } from './LiveChecks';

export function Home() {
  const { user, setUser } = useSession();
  const [editing, setEditing] = useState(false);
  const [hosp, setHosp] = useState(user.orgName ?? '');
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<unknown>(null);
  const saveHospital = async () => {
    setSaving(true); setSaveErr(null);
    try { setUser(await api.updateMyOrganisation({ orgName: hosp })); setEditing(false); } catch (e) { setSaveErr(e); } finally { setSaving(false); }
  };
  const nav = useNavigate();
  const lic = useLoad(() => api.getMyLicence());
  const orders = useLoad(() => api.listMyOrders());
  const missing = lic.error instanceof MediTrustApiError && lic.error.code === 'LICENCE_MISSING';
  const active = lic.data?.status === 'active';
  return (
    <Page title={`Welcome, ${user.displayName}`} subtitle={user.orgName ? `${user.orgName} · every order you issue is signed by your own DID.` : 'Every order you issue is signed by your own DID.'}
      actions={<Button onClick={() => nav('/consult')} disabled={!active}>New consultation</Button>}>
      <LiveChecks />
      <Card title="Hospital / clinic" actions={!editing && <Button size="sm" variant="ghost" onClick={() => { setHosp(user.orgName ?? ''); setEditing(true); }}>{user.orgName ? 'Change' : 'Add'}</Button>}>
        {saveErr ? <ErrorNotice error={saveErr} /> : null}
        {editing ? (
          <div className="mt-stack">
            <TextField label="Hospital or clinic name" value={hosp} onChange={(e) => setHosp(e.target.value)} placeholder="Sunrise Children's Hospital, Chennai" />
            <Row><Button loading={saving} disabled={hosp.trim().length < 2} onClick={() => void saveHospital()}>Save</Button><Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></Row>
          </div>
        ) : user.orgName ? <p><strong>{user.orgName}</strong><span className="mt-hint"> · printed on your prescriptions</span></p>
          : <p className="mt-hint">Add the hospital or clinic you practise at. It is printed on your prescriptions.</p>}
      </Card>
      {lic.loading ? <Spinner /> : missing ? <ResultBanner tone="bad" title="No licence on your DID" detail="Ask the regulator to issue your licence before you can write orders." />
        : lic.error ? <ErrorNotice error={lic.error} /> : lic.data && (
          <>
            {!active && <ResultBanner status={lic.data.status} title={`Your licence is ${lic.data.status}`} detail={`${lic.data.statusReason ?? 'Contact the regulator.'} You cannot issue new orders.`} />}
            <Card title="My licence" actions={<StatusBadge status={lic.data.status} />}>
              <KeyValue items={[
                { label: 'Name', value: lic.data.holderName },
                ...(user.orgName ? [{ label: 'Hospital', value: user.orgName }] : []),
                { label: 'Registration no.', value: lic.data.licenceNo },
                { label: 'Authority', value: lic.data.authority },
                { label: 'Valid until', value: fmtDate(lic.data.validUntil) },
                { label: 'Register', value: lic.data.registerSource },
                { label: 'My DID', value: <span className="mt-mono">{user.did}</span> },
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
