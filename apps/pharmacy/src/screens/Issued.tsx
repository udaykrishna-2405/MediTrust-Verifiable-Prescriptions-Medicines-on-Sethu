import { useState } from 'react';
import { REVOCATION_REASONS, SUSPENSION_REASONS } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, Row, SelectField, Spinner, StatusBadge, TextField, fmtDateTime, useLoad } from '@meditrust/ui';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

type Action = 'revoke' | 'suspend' | 'reinstate';

/** Records this organisation issued, with withdraw (revoke) and under review (suspend / reinstate). */
export function Issued() {
  const nav = useNavigate();
  const { data, loading, error, reload } = useLoad(() => api.listIssuedRecords());
  const [act, setAct] = useState<{ id: string; action: Action } | null>(null);
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [err, setErr] = useState<unknown>(null);
  const [fieldErr, setFieldErr] = useState('');
  const [busy, setBusy] = useState(false);
  const reasons = act?.action === 'revoke' ? REVOCATION_REASONS['sudophish-record-v1'] : SUSPENSION_REASONS['sudophish-record-v1'];
  const open = (id: string, action: Action) => { setAct({ id, action }); setReason(action === 'revoke' ? REVOCATION_REASONS['sudophish-record-v1'][0] : SUSPENSION_REASONS['sudophish-record-v1'][0]); setText(''); setErr(null); };
  const submit = async () => {
    if (act!.action !== 'reinstate' && text.trim().length < 3) { setFieldErr('Say why, in a few words'); return; }
    setBusy(true); setErr(null);
    try {
      const p = { credentialId: act!.id };
      if (act!.action === 'revoke') await api.revokeCredential(p, { reasonCode: reason, reasonText: text.trim() });
      else if (act!.action === 'suspend') await api.suspendCredential(p, { reasonCode: reason, reasonText: text.trim() });
      else await api.reinstateCredential(p, text.trim() ? { note: text.trim() } : {});
      setAct(null); await reload();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <Page title="Issued records" subtitle="Only you can withdraw or put your own records under review. The patient and doctor see the change at once.">
      {error ? <ErrorNotice error={error} /> : null}
      {act && (
        <Card title={act.action === 'revoke' ? 'Withdraw record (permanent)' : act.action === 'suspend' ? 'Put under review' : 'Reinstate'}>
          <div className="mt-stack">
            {err ? <ErrorNotice error={err} /> : null}
            {act.action !== 'reinstate' && <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={reasons.map((r) => ({ value: r, label: r.replace(/_/g, ' ') }))} />}
            <TextField label={act.action === 'reinstate' ? 'Note (optional)' : 'Explanation'} value={text} onChange={(e) => { setText(e.target.value); setFieldErr(''); }} error={fieldErr || undefined} />
            <Row><Button variant={act.action === 'revoke' ? 'danger' : 'primary'} loading={busy} onClick={() => void submit()}>Confirm</Button><Button variant="ghost" onClick={() => setAct(null)}>Back</Button></Row>
          </div>
        </Card>
      )}
      {loading ? <Spinner /> : (
        <DataTable rows={data ?? []} empty="Nothing issued yet" columns={[
          { header: 'Issued', cell: (r) => fmtDateTime(r.createdAt) },
          { header: 'Type', cell: (r) => r.recordType.replace('_', ' ') },
          { header: 'Amount', cell: (r) => (r.totalAmount ? `₹${r.totalAmount}` : '—') },
          { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          { header: '', cell: (r) => (
            <Row>
              <Button size="sm" variant="secondary" onClick={() => nav(`/receipts/${encodeURIComponent(r.credentialId)}`)}>View</Button>
              <Button size="sm" variant="secondary" onClick={() => nav(`/receipts/${encodeURIComponent(r.credentialId)}?print=1`)}>Print invoice</Button>
              {r.status === 'active' && <Button size="sm" variant="ghost" onClick={() => open(r.credentialId, 'suspend')}>Review</Button>}
              {r.status === 'suspended' && <Button size="sm" variant="ghost" onClick={() => open(r.credentialId, 'reinstate')}>Reinstate</Button>}
              {r.status !== 'revoked' && <Button size="sm" variant="ghost" onClick={() => open(r.credentialId, 'revoke')}>Withdraw</Button>}
            </Row>
          ) },
        ]} />
      )}
    </Page>
  );
}
