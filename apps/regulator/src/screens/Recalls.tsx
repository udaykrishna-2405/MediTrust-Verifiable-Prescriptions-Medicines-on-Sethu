import { useState } from 'react';
import { REVOCATION_REASONS, SUSPENSION_REASONS } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, ResultBanner, Row, SelectField, Spinner, StatusBadge, TextField, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';

type Action = 'recall' | 'hold' | 'release';
const reasonsFor = (a: Action) => a === 'recall' ? REVOCATION_REASONS['sudophish-batch-v1'] : a === 'hold' ? SUSPENSION_REASONS['sudophish-batch-v1'] : ['released'];

/** Recall (permanent, revokes every batch credential), hold (suspend) or release (reinstate). Reaches pharmacies and patients whose receipts carry the batch. */
export function Recalls() {
  const recalls = useLoad(() => api.listRecalls());
  const batches = useLoad(() => api.listBatches());
  const [f, setF] = useState<{ batchNo: string; action: Action; reasonCode: string; reasonText: string; severity: 'low' | 'high' | 'critical' }>({ batchNo: '', action: 'hold', reasonCode: reasonsFor('hold')[0], reasonText: '', severity: 'high' });
  const [err, setErr] = useState<unknown>(null);
  const [fieldErr, setFieldErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const options = (batches.data ?? []).filter((b) => f.action === 'release' ? b.status === 'on_hold' : b.status !== 'recalled');
  const submit = async () => {
    if (!f.batchNo) { setFieldErr('Pick a batch'); return; }
    if (f.reasonText.trim().length < 3) { setFieldErr('Say why, in a few words'); return; }
    setBusy(true); setErr(null); setFieldErr('');
    try {
      const r = await api.createRecall({ ...f, reasonText: f.reasonText.trim() });
      setDone(`${r.action} ${r.batchNo}: ${r.pharmaciesNotified} pharmacies and ${r.patientsNotified} patients notified`);
      setF({ ...f, batchNo: '', reasonText: '' });
      await Promise.all([recalls.reload(), batches.reload()]);
    } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <Page title="Recalls and holds" subtitle="Recall is permanent. Hold pauses a batch while you investigate; release lifts it.">
      {err ? <ErrorNotice error={err} /> : null}
      {done && <ResultBanner status="verified" title="Done" detail={done} />}
      <Card title="Act on a batch">
        <div className="mt-stack">
          <div className="mt-grid-2">
            <SelectField label="Action" value={f.action} onChange={(e) => { const a = e.target.value as Action; setF({ ...f, action: a, batchNo: '', reasonCode: reasonsFor(a)[0] }); }}
              options={[{ value: 'hold', label: 'Hold (reversible)' }, { value: 'release', label: 'Release a hold' }, { value: 'recall', label: 'Recall (permanent)' }]} />
            <SelectField label="Batch" value={f.batchNo} onChange={(e) => setF({ ...f, batchNo: e.target.value })}
              options={[{ value: '', label: options.length ? 'Choose…' : 'No eligible batches' }, ...options.map((b) => ({ value: b.batchNo, label: `${b.batchNo} · ${b.brand}` }))]} />
            <SelectField label="Reason" value={f.reasonCode} onChange={(e) => setF({ ...f, reasonCode: e.target.value })} options={reasonsFor(f.action).map((r) => ({ value: r, label: r.replace(/_/g, ' ') }))} />
            <SelectField label="Severity" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as typeof f.severity })} options={['low', 'high', 'critical'].map((s) => ({ value: s, label: s }))} />
          </div>
          <TextField label="Public explanation" value={f.reasonText} onChange={(e) => { setF({ ...f, reasonText: e.target.value }); setFieldErr(''); }} error={fieldErr} />
          {f.action === 'recall' && <ResultBanner tone="bad" title="Permanent" detail="Every pack of this batch will show as recalled, and patients with it on a receipt get an alert." />}
          <Row><Button variant={f.action === 'recall' ? 'danger' : 'primary'} loading={busy} onClick={() => void submit()}>Confirm</Button></Row>
        </div>
      </Card>
      <Card title="History">
        {recalls.loading ? <Spinner /> : (
          <DataTable rows={recalls.data ?? []} empty="No recalls or holds" columns={[
            { header: 'When', cell: (r) => fmtDateTime(r.at) },
            { header: 'Batch', cell: (r) => <><strong>{r.batchNo}</strong><div className="mt-hint">{r.brand}</div></> },
            { header: 'Action', cell: (r) => <StatusBadge status={r.action === 'recall' ? 'revoked' : r.action === 'hold' ? 'suspended' : 'active'}>{r.action}</StatusBadge> },
            { header: 'Reason', cell: (r) => `${r.reasonCode.replace(/_/g, ' ')} — ${r.reasonText}` },
            { header: 'Reached', cell: (r) => `${r.pharmaciesNotified} pharmacies · ${r.patientsNotified} patients` },
          ]} />
        )}
      </Card>
    </Page>
  );
}
