import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Button, ErrorNotice, Page, RecordDocument, Row, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

/** An issued record in full — view it again, open the report PDF, print the bill. */
export function RecordPage() {
  const { credentialId = '' } = useParams();
  const { data, loading, error } = useLoad(() => api.getIssuedRecord({ credentialId }), [credentialId]);
  const [params] = useSearchParams();
  // Opened from a list's Print button: show the print dialog as soon as the bill is on screen.
  useEffect(() => { if (data && params.get('print') === '1') { const t = setTimeout(() => window.print(), 400); return () => clearTimeout(t); } }, [data, params]);
  return (
    <Page title={data?.recordType === 'test_report' ? 'Lab report' : data?.recordType === 'receipt' ? 'Receipt' : 'Record'}
      subtitle="Exactly what was issued, with its live status. Print the bill or save it as a PDF."
      actions={<Row><Button className="mt-no-print" disabled={!data} onClick={() => window.print()}>Print bill</Button><span className="mt-no-print"><Link href="/issued">Back to issued reports</Link></span></Row>}>
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Spinner /> : data && <RecordDocument r={data} api={api} />}
    </Page>
  );
}
