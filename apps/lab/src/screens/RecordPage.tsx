import { useParams } from 'react-router-dom';
import { Button, ErrorNotice, Page, RecordDocument, Row, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

/** An issued record in full — view it again, open the report PDF, print the bill. */
export function RecordPage() {
  const { credentialId = '' } = useParams();
  const { data, loading, error } = useLoad(() => api.getIssuedRecord({ credentialId }), [credentialId]);
  return (
    <Page title={data?.recordType === 'test_report' ? 'Lab report' : data?.recordType === 'receipt' ? 'Receipt' : 'Record'}
      subtitle="Exactly what was issued, with its live status. Print the bill or save it as a PDF."
      actions={<Row><Button className="mt-no-print" disabled={!data} onClick={() => window.print()}>Print</Button><span className="mt-no-print"><Link href="/issued">Back to issued reports</Link></span></Row>}>
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Spinner /> : data && <RecordDocument r={data} api={api} />}
    </Page>
  );
}
