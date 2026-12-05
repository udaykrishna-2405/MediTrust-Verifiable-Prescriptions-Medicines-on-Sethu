import { useEffect } from 'react';
import { encodeQr } from '@meditrust/shared';
import { Card, EmptyState, ErrorNotice, KeyValue, Page, QrCode, Spinner, StatusBadge, fmtDate, useLoad, useSession } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';
import { KIND_TITLE, kindOf, stateOf, titleOf, type Kind } from './kinds';

const ORDER: Kind[] = ['order', 'report', 'receipt', 'licence', 'other'];

export function Wallet() {
  const { user } = useSession();
  const { data, loading, error, reload } = useLoad(() => api.getVaultCredentials());
  // New prescriptions, reports and receipts appear without a reload: refresh every 5 s and when the tab comes back.
  useEffect(() => {
    const t = setInterval(() => void reload(), 10000);
    const onFocus = () => void reload();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [reload]);
  useEffect(() => { if (data?.length) void api.ackVaultCredentials({ credentialIds: data.map((c) => c.credentialId) }).catch(() => undefined); }, [data]);
  if (loading && !data) return <Page title="Wallet"><Spinner /></Page>;
  const all = data ?? [];
  const hid = all.find((c) => kindOf(c) === 'healthId');
  return (
    <Page title="Wallet" subtitle="Everything here is signed by whoever issued it. You choose what to share.">
      {error ? <ErrorNotice error={error} /> : null}
      <Card title="My health ID">
        {hid ? (
          <div className="mt-stack">
            <QrCode value={encodeQr('pat', { v: 1, did: user.did! })} caption="Show this to your doctor. It only lets them ASK — you approve on this phone." />
            <KeyValue items={[
              { label: 'Health ID', value: <span className="mt-mono">{String(hid.claims.health_id)}</span> },
              { label: 'Name', value: String(hid.claims.holder_name) },
              { label: 'Age band', value: String(hid.claims.age_band) },
              ...(hid.claims.blood_group ? [{ label: 'Blood group', value: String(hid.claims.blood_group) }] : []),
              { label: 'Issued by', value: hid.issuerName },
              { label: 'Status', value: <StatusBadge status={hid.status ?? 'active'} /> },
            ]} />
          </div>
        ) : <EmptyState title="No health ID yet">It is issued when you sign up. Sign out and in again if it is missing.</EmptyState>}
      </Card>
      {ORDER.map((k) => {
        const items = all.filter((c) => kindOf(c) === k);
        if (!items.length) return null;
        return (
          <Card key={k} title={KIND_TITLE[k]}>
            <ul className="mt-list">
              {items.map((c) => (
                <li key={c.credentialId} className="mt-list-item">
                  <Link href={`/credential/${encodeURIComponent(c.credentialId)}`}>
                    <strong>{titleOf(c)}</strong>
                    <div className="mt-hint">{c.issuerName} · {fmtDate(c.receivedAt)}{c.validUntil ? ` · until ${fmtDate(c.validUntil)}` : ''}</div>
                  </Link>
                  <StatusBadge status={stateOf(c).status}>{stateOf(c).label}</StatusBadge>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {all.length <= 1 && <EmptyState title="Nothing else yet">Orders from your doctor, lab reports and pharmacy receipts will appear here.</EmptyState>}
    </Page>
  );
}
