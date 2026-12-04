import { useParams } from 'react-router-dom';
import { Button, ErrorNotice, InvoiceDocument, Page, Row, Spinner, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { Link } from '../Link';

/** Printable GST invoice. "Print" opens the browser's print dialog (save as PDF works too). */
export function InvoicePrint() {
  const { credentialId = '' } = useParams();
  const { data, loading, error } = useLoad(() => api.getInvoice({ credentialId }), [credentialId]);
  return (
    <Page title="Invoice" subtitle="Print it, or save it as a PDF from the print dialog."
      actions={<Row><Button className="mt-no-print" disabled={!data} onClick={() => window.print()}>Print invoice</Button><span className="mt-no-print"><Link href="/invoices">Back to invoices</Link></span></Row>}>
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Spinner /> : data && <InvoiceDocument inv={data} />}
    </Page>
  );
}
