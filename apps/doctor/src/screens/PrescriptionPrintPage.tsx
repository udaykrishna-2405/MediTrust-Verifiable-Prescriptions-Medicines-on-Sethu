import { useParams } from 'react-router-dom';
import { Button, ErrorNotice, Page, PrescriptionDocument, Row, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

/** Reprint any order you issued, with its Order QR (save as PDF from the print dialog). */
export function PrescriptionPrintPage() {
  const { orderId = '' } = useParams();
  const { data, loading, error } = useLoad(() => api.getPrescriptionPrint({ orderId }), [orderId]);
  return (
    <Page title={data?.orderType === 'test' ? 'Test order' : 'Prescription'} subtitle="Print it for the patient, or save it as a PDF from the print dialog."
      actions={<Row><Button className="mt-no-print" disabled={!data} onClick={() => window.print()}>Print</Button><span className="mt-no-print"><Link href="/history">Back to history</Link></span></Row>}>
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Spinner /> : data && <PrescriptionDocument p={data} />}
    </Page>
  );
}
