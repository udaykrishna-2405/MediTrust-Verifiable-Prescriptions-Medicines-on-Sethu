import { Card, EmptyState, ErrorNotice, Page, ResultBanner, Spinner, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

const TONE = { recall: 'bad', quality_hold: 'warn', order_cancelled: 'bad', doctor_licence_changed: 'warn' } as const;

/** Recalls matched against batch numbers on your receipts, cancelled orders, doctor licence changes. */
export function Alerts() {
  const { data, loading, error } = useLoad(() => api.getVaultAlerts());
  return (
    <Page title="Alerts" subtitle="We match recalls against the batch numbers on your pharmacy receipts.">
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Spinner /> : !data?.length ? <EmptyState title="All clear">No recalls or changes affect you.</EmptyState> : data.map((a) => (
        <Card key={a.alertId}>
          <ResultBanner tone={TONE[a.kind]} title={a.title} detail={a.detail} />
          <p className="mt-hint">{fmtDateTime(a.createdAt)}{a.batchNo ? ` · batch ${a.batchNo}` : ''}{a.credentialId && <> · <Link href={`/credential/${encodeURIComponent(a.credentialId)}`}>Open</Link></>}</p>
        </Card>
      ))}
    </Page>
  );
}
