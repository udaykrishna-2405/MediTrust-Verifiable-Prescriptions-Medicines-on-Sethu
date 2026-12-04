import { Card, ErrorNotice, LicenceCheckView, Page, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Report } from './Report';
import { usePayload } from './util';

/** "Trusted by MediTrust" counter QR at a pharmacy, lab or manufacturer: the licence, checked live. */
export function TrustedPage() {
  const { payload, error } = usePayload('org');
  const r = useLoad(() => (payload ? api.checkLicence({ did: payload.did }) : Promise.reject(error)), [payload?.did]);
  const kind = r.data?.licenceType === 'lab' ? 'lab' : 'pharmacy';
  return (
    <Page title="Is this place licensed?">
      {error || r.error ? <ErrorNotice error={error ?? r.error} /> : null}
      {r.loading && payload ? <Spinner label="Checking the licence on Sethu" /> : r.data && (
        <><Card><LicenceCheckView c={r.data} /></Card><Card><Report kind={kind} refId={payload!.did} /></Card></>
      )}
    </Page>
  );
}
