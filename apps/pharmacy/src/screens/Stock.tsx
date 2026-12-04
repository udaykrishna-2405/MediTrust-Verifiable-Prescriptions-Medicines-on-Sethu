import { useEffect, useState } from 'react';
import type { BatchHistoryEvent } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, ResultBanner, Spinner, StatusBadge, fmtDate, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

export function Stock() {
  const { data, loading, error, reload } = useLoad(() => api.listStock());
  // Keep statuses live: a maker can withdraw an invoice or recall a batch at any time.
  useEffect(() => { const t = setInterval(() => void reload(), 15_000); return () => clearInterval(t); }, [reload]);
  const withdrawn = (data ?? []).filter((s) => s.invoice && s.invoice.status !== 'active');
  const [hist, setHist] = useState<{ batchNo: string; events: BatchHistoryEvent[] } | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const show = async (batchNo: string) => { try { setHist({ batchNo, events: await api.getBatchHistory({ batchNo }) }); } catch (e) { setErr(e); } };
  return (
    <Page title="Stock" subtitle="Batches your manufacturers sent you, each with a signed batch credential and invoice. The maker’s licence is re-checked live.">
      {error ? <ErrorNotice error={error} /> : null}
      {err ? <ErrorNotice error={err} /> : null}
      {withdrawn.length > 0 && (
        <ResultBanner tone="warn" title={`${withdrawn.length} invoice${withdrawn.length === 1 ? '' : 's'} withdrawn or on hold by the maker`}
          detail={withdrawn.map((s) => `${s.batchNo} (${s.maker.name})${s.invoice?.reason ? `: ${s.invoice.reason}` : ''}`).join(' · ')} />
      )}
      {loading && !data ? <Spinner /> : (
        <DataTable rows={data ?? []} empty="No stock received yet" columns={[
          { header: 'Batch', cell: (s) => <span className="mt-mono">{s.batchNo}</span> },
          { header: 'Product', cell: (s) => `${s.brand} (${s.generic})` },
          { header: 'Packs', cell: (s) => s.receivedQuantity },
          { header: 'Expiry', cell: (s) => fmtDate(s.expiryDate) },
          { header: 'Batch status', cell: (s) => <StatusBadge status={s.status} /> },
          { header: 'Maker licence', cell: (s) => <StatusBadge status={s.maker.licenceStatus}>{s.maker.name}: {s.maker.licenceStatus}</StatusBadge> },
          { header: 'Invoice', cell: (s) => (s.invoice ? (
            <>
              ₹{s.invoice.totalAmount}{' '}
              <StatusBadge status={s.invoice.status}>{s.invoice.status === 'revoked' ? 'Withdrawn' : s.invoice.status === 'suspended' ? 'On hold' : 'Valid'}</StatusBadge>
              {' '}<Link href={`/stock/invoice/${encodeURIComponent(s.invoice.credentialId)}`}>Invoice</Link>
              {s.invoice.status !== 'active' && <div className="mt-hint">{s.invoice.reason ?? ''}{s.invoice.changedAt ? ` · ${fmtDateTime(s.invoice.changedAt)}` : ''}</div>}
            </>
          ) : '—') },
          { header: '', cell: (s) => <Button size="sm" variant="ghost" onClick={() => void show(s.batchNo)}>History</Button> },
        ]} />
      )}
      {hist && (
        <Card title={`Chain of custody · ${hist.batchNo}`} actions={<Button size="sm" variant="ghost" onClick={() => setHist(null)}>Close</Button>}>
          <ul className="mt-list">
            {hist.events.map((e, i) => (
              <li key={i} className="mt-list-item"><span><strong>{e.event.replace('_', ' ')}</strong>{e.toName ? ` → ${e.toName}` : ''}{e.note ? ` · ${e.note}` : ''}</span><span className="mt-hint">{fmtDateTime(e.at)}</span></li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
