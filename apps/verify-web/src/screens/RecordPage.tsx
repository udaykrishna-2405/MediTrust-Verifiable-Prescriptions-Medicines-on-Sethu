import { Card, ErrorNotice, Page, RecordVerifyView, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { usePayload } from './util';

/** Record QR on a lab report, receipt or invoice. */
export function RecordPage() {
  const { payload, error } = usePayload('rec');
  const r = useLoad(() => (payload ? api.verifyRecordQr({ token: payload.t }) : Promise.reject(error)), [payload?.t]);
  return (
    <Page title="Lab report, receipt or invoice" subtitle="Checked live on Sethu. Compare what you see here with the paper.">
      {error || r.error ? <ErrorNotice error={error ?? r.error} /> : null}
      {r.loading && payload ? <Spinner label="Checking on Sethu" /> : r.data && <Card><RecordVerifyView r={r.data} /></Card>}
    </Page>
  );
}
