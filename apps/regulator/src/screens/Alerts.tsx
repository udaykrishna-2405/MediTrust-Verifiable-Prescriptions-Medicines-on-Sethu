import { useState } from 'react';
import type { AuditVerify } from '@meditrust/shared';
import { Button, Card, DataTable, ErrorNotice, Page, ResultBanner, Spinner, StatusBadge, fmtDateTime, useLoad } from '@meditrust/ui';
import { api } from '../api';

export function Alerts() {
  const alerts = useLoad(() => api.listAlerts());
  const log = useLoad(() => api.listRevocations());
  const [audit, setAudit] = useState<AuditVerify | null>(null);
  const [err, setErr] = useState<unknown>(null);
  return (
    <Page title="Alerts and audit" subtitle="Clone alerts, reports from the public, licence suspensions, revocations and reinstatements, and the tamper-evident audit log."
      actions={<Button variant="secondary" onClick={() => api.verifyAuditChain().then(setAudit).catch(setErr)}>Check audit chain</Button>}>
      {err ? <ErrorNotice error={err} /> : null}
      {audit && <ResultBanner status={audit.ok ? 'verified' : 'failed'} title={audit.ok ? 'Audit chain intact' : 'Audit chain broken'} detail={`${audit.length} entries${audit.brokenAtSeq ? `, broken at #${audit.brokenAtSeq}` : ''}`} />}
      <Card title="Alerts">
        {alerts.loading ? <Spinner /> : (
          <DataTable rows={alerts.data ?? []} empty="No alerts" columns={[
            { header: 'When', cell: (a) => fmtDateTime(a.createdAt) },
            { header: 'Kind', cell: (a) => <StatusBadge status={a.kind === 'licence_reinstated' ? 'active' : a.kind === 'licence_suspended' ? 'suspended' : a.kind.includes('report') ? 'pending' : 'failed'}>{a.kind.replace(/_/g, ' ')}</StatusBadge> },
            { header: 'About', cell: (a) => <span className="mt-mono">{a.ref.length > 40 ? `${a.ref.slice(0, 40)}…` : a.ref}</span> },
            { header: 'Detail', cell: (a) => a.detail },
          ]} />
        )}
      </Card>
      <Card title="Status changes (reasons stay off-chain)">
        {log.loading ? <Spinner /> : (
          <DataTable rows={log.data ?? []} empty="No changes yet" columns={[
            { header: 'When', cell: (r) => fmtDateTime(r.at) },
            { header: 'Issuer', cell: (r) => r.issuerName },
            { header: 'Credential', cell: (r) => r.schemaId.replace('sudophish-', '').replace('-v1', '') },
            { header: 'Action', cell: (r) => <StatusBadge status={r.action === 'reinstated' ? 'active' : r.action}>{r.action}</StatusBadge> },
            { header: 'Reason', cell: (r) => `${r.reasonCode.replace(/_/g, ' ')}${r.reasonText ? ` — ${r.reasonText}` : ''}` },
          ]} />
        )}
      </Card>
    </Page>
  );
}
