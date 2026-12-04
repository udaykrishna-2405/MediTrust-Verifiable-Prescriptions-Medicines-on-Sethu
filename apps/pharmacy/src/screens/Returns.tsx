import { useState } from 'react';
import { Button, Card, DataTable, ErrorNotice, Page, Spinner, StatusBadge, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';

export function Returns() {
  const returns = useLoad(() => api.listStockToReturn());
  const recalls = useLoad(() => api.listRecalls());
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState('');
  const send = async (batchNo: string, quantity: number, reasonCode: string) => {
    setBusy(batchNo); setErr(null);
    try {
      await api.returnStock({ batchNo, quantity, reasonCode: (['quality_recall', 'formulation_discontinued', 'expired'].includes(reasonCode) ? reasonCode : 'quality_recall') as never });
      await returns.reload();
    } catch (e) { setErr(e); } finally { setBusy(''); }
  };
  return (
    <Page title="Returns and recalls" subtitle="Recalled, held or expired stock must not be sold. Record what you send back.">
      {err ? <ErrorNotice error={err} /> : null}
      <Card title="To return">
        {returns.loading ? <Spinner /> : (
          <DataTable rows={returns.data ?? []} empty="Nothing to return" columns={[
            { header: 'Batch', cell: (r) => <span className="mt-mono">{r.batchNo}</span> },
            { header: 'Product', cell: (r) => r.brand },
            { header: 'Why', cell: (r) => `${r.reasonCode.replace(/_/g, ' ')}${r.reasonText ? ` — ${r.reasonText}` : ''}` },
            { header: 'Packs held', cell: (r) => r.quantityHeld },
            { header: '', cell: (r) => <Button size="sm" loading={busy === r.batchNo} onClick={() => void send(r.batchNo, r.quantityHeld, r.reasonCode)}>Mark returned</Button> },
          ]} />
        )}
      </Card>
      <Card title="Recall notices">
        {recalls.loading ? <Spinner /> : (
          <DataTable rows={recalls.data ?? []} empty="No recalls" columns={[
            { header: 'When', cell: (r) => fmtDateTime(r.at) },
            { header: 'Batch', cell: (r) => `${r.batchNo} · ${r.brand}` },
            { header: 'Action', cell: (r) => <StatusBadge status={r.action === 'recall' ? 'recalled' : r.action === 'hold' ? 'on_hold' : 'active'}>{r.action}</StatusBadge> },
            { header: 'Reason', cell: (r) => r.reasonText },
          ]} />
        )}
      </Card>
    </Page>
  );
}
