import { Card, ErrorNotice, OrderVerifyView, Page, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { usePayload } from './util';

/** Order QR: proves the order is real and how much is left. No medical details — those come from the patient's vault. */
export function OrderPage() {
  const { payload, error } = usePayload('ord');
  const r = useLoad(() => (payload ? api.verifyOrderQr({ orderToken: payload.t }) : Promise.reject(error)), [payload?.t]);
  return (
    <Page title="Doctor’s order" subtitle="The pharmacy or lab still asks the patient’s vault for the details.">
      {error || r.error ? <ErrorNotice error={error ?? r.error} /> : null}
      {r.loading && payload ? <Spinner label="Checking on Sethu" /> : r.data && <Card><OrderVerifyView r={r.data} /></Card>}
    </Page>
  );
}
