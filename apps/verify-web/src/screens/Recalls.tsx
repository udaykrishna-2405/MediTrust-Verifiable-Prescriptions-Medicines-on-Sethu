import { Card, DataTable, ErrorNotice, Page, Spinner, StatusBadge, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';

/** Public list of recalls and quality holds. */
export function Recalls() {
  const { data, loading, error } = useLoad(() => api.listRecalls());
  return (
    <Page title="Recalls and holds" subtitle="Batches manufacturers have pulled or paused. Check the batch number printed on your strip.">
      {error ? <ErrorNotice error={error} /> : null}
      <Card>
        {loading ? <Spinner /> : (
          <DataTable rows={data ?? []} empty="No recalls right now" columns={[
            { header: 'Batch', cell: (r) => <><strong>{r.batchNo}</strong><div className="mt-hint">{r.brand}</div></> },
            { header: 'Status', cell: (r) => <StatusBadge status={r.action === 'recall' ? 'recalled' : r.action === 'hold' ? 'on_hold' : 'active'}>{r.action === 'release' ? 'Released' : undefined}</StatusBadge> },
            { header: 'Why', cell: (r) => r.reasonText },
            { header: 'Severity', cell: (r) => r.severity },
            { header: 'When', cell: (r) => fmtDateTime(r.at) },
          ]} />
        )}
      </Card>
    </Page>
  );
}
