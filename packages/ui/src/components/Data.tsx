import { useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';

/** Label → value list (licence details, prescription summary, batch info). */
export function KeyValue({ items }: { items: { label: ReactNode; value: ReactNode }[] }) {
  return (
    <dl className="mt-kv">
      {items.map((it, i) => (
        <div key={i} style={{ display: 'contents' }}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Every QR in MediTrust (Doctor Identity, Prescription, request, My ID). Error correction M, quiet zone included. */
/** A QR code with its exact value printed below it (selectable, copyable, also printed on paper). */
export function QrCode({ value, size = 220, caption }: { value: string; size?: number; caption?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => undefined);
  };
  return (
    <figure className="mt-qr" style={{ margin: 0 }}>
      <QRCodeSVG value={value} size={size} level="M" marginSize={2} />
      {caption && <figcaption className="mt-qr-caption">{caption}</figcaption>}
      <div className="mt-qr-value" style={{ maxWidth: Math.max(size, 260) }}>
        <code aria-label="QR code value">{value}</code>
        <button type="button" className="mt-qr-copy mt-no-print" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </figure>
  );
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span className="mt-row" role="status">
      <span className="mt-spinner" aria-hidden="true" />
      <span>{label}…</span>
    </span>
  );
}

export interface Column<T> { header: ReactNode; cell: (row: T) => ReactNode }

export function DataTable<T>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty?: ReactNode }) {
  if (rows.length === 0) return <EmptyState title={empty ?? 'Nothing here yet'} />;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="mt-table">
        <thead>
          <tr>{columns.map((c, i) => <th key={i}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{columns.map((c, j) => <td key={j}>{c.cell(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
