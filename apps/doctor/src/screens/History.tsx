import { useState } from 'react';
import { REVOCATION_REASONS } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, Row, SelectField, Spinner, StatusBadge, TextField, fmtDateTime, useLoad } from '@meditrust/ui';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

export function History() {
  const nav = useNavigate();
  const { data, loading, error, reload } = useLoad(() => api.listMyOrders());
  const [cancelId, setCancelId] = useState('');
  const [reason, setReason] = useState<string>('cancelled_by_doctor');
  const [text, setText] = useState('');
  const [err, setErr] = useState<unknown>(null);
  const [fieldErr, setFieldErr] = useState('');
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (text.trim().length < 3) { setFieldErr('Say why, in a few words'); return; }
    setBusy(true); setErr(null);
    try { await api.cancelOrder({ orderId: cancelId }, { reasonCode: reason, reasonText: text.trim() }); setCancelId(''); setText(''); await reload(); }
    catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <Page title="My orders" subtitle="Fill status is live: every pharmacy and lab updates the same counter.">
      {error ? <ErrorNotice error={error} /> : null}
      {cancelId && (
        <Card title="Cancel order">
          <div className="mt-stack">
            {err ? <ErrorNotice error={err} /> : null}
            <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REVOCATION_REASONS['sudophish-order-v1'].filter((r) => r !== 'used_up').map((r) => ({ value: r, label: r.replace(/_/g, ' ') }))} />
            <TextField label="Note (shown to the patient)" value={text} onChange={(e) => { setText(e.target.value); setFieldErr(''); }} error={fieldErr || undefined} />
            <Row><Button variant="danger" loading={busy} onClick={() => void cancel()}>Cancel order</Button><Button variant="ghost" onClick={() => setCancelId('')}>Keep it</Button></Row>
          </div>
        </Card>
      )}
      {loading ? <Spinner /> : (
        <DataTable rows={data ?? []} empty="No orders yet" columns={[
          { header: 'Issued', cell: (o) => fmtDateTime(o.createdAt) },
          { header: 'Type', cell: (o) => o.orderType },
          { header: 'Order', cell: (o) => o.title },
          { header: 'Given', cell: (o) => (o.quantityTotal !== undefined ? `${o.quantityTotal - (o.quantityLeft ?? 0)} of ${o.quantityTotal}` : '—') },
          { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
          { header: '', cell: (o) => (
            <Row>
              <Button size="sm" variant="secondary" onClick={() => nav(`/history/${o.orderId}/print`)}>Print</Button>
              {(o.status === 'issued' || o.status === 'partly_filled') && <Button size="sm" variant="ghost" onClick={() => setCancelId(o.orderId)}>Cancel</Button>}
            </Row>
          ) },
        ]} />
      )}
    </Page>
  );
}
