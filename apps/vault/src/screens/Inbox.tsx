import { DISCLOSURE } from '@meditrust/shared';
import { Card, EmptyState, ErrorNotice, Page, Spinner, fmtDateTime, usePoll } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

/** Requests waiting for this patient (a doctor, pharmacy or lab asked using your health ID QR). Polls every 3 s. */
export function Inbox() {
  const { value: data, error } = usePoll(() => api.getVaultRequests(), () => false, 3000, 10 * 60_000);
  return (
    <Page title="Requests" subtitle="Nothing is shared until you open a request and approve it.">
      {error ? <ErrorNotice error={error} /> : null}
      {!data ? <Spinner /> : !data.length ? <EmptyState title="No requests waiting">When a doctor, pharmacy or lab asks for something, it shows up here.</EmptyState> : (
        <Card>
          <ul className="mt-list">
            {data.map((r) => (
              <li key={r.requestId} className="mt-list-item">
                <Link href={`/share/${r.requestId}`}><strong>{r.verifierName}</strong><div className="mt-hint">{DISCLOSURE[r.purpose].label} · until {fmtDateTime(r.expiresAt)}</div></Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
