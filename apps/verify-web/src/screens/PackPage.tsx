import { useState } from 'react';
import type { BatchHistoryEvent } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, PackResultView, Page, Spinner, StatusBadge, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Report } from './Report';
import { usePayload } from './util';

export function PackPage() {
  const { payload, raw, error } = usePayload('pack');
  const r = useLoad(() => (payload ? api.verifyPack({ qr: raw, context: 'public' }) : Promise.reject(error)), [raw]);
  const [hist, setHist] = useState<BatchHistoryEvent[] | null>(null);
  return (
    <Page title="Medicine pack">
      {error || r.error ? <ErrorNotice error={error ?? r.error} /> : null}
      {r.loading && payload ? <Spinner label="Checking on Sethu" /> : r.data && (
        <>
          <Card><PackResultView r={r.data} /></Card>
          {r.data.batch && (
            <Card title="Journey of this batch">
              {!hist ? <Button variant="secondary" onClick={() => api.getBatchHistory({ batchNo: r.data!.batch!.batchNo }).then(setHist).catch(() => setHist([]))}>Show</Button> : (
                <DataTable rows={hist} empty="No events" columns={[
                  { header: 'When', cell: (h) => fmtDateTime(h.at) },
                  { header: 'Event', cell: (h) => <StatusBadge status={h.event === 'recalled' ? 'recalled' : h.event === 'on_hold' ? 'on_hold' : 'active'}>{h.event.replace('_', ' ')}</StatusBadge> },
                  { header: 'To', cell: (h) => h.toName ?? '' },
                ]} />
              )}
            </Card>
          )}
          <Card><Report kind="pack" refId={payload!.s} /></Card>
        </>
      )}
    </Page>
  );
}
