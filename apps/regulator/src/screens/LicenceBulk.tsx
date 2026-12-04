/**
 * Bulk "Add licences" from an Excel sheet: download the template, upload, see every row checked
 * before anything is sent, then add them one by one (each row is one licence credential on Sethu).
 */
import { useState } from 'react';
import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import { Button, DataTable, ErrorNotice, ResultBanner, Row, StatusBadge } from '@meditrust/ui';
import { api } from '../api';

const TYPES = ['doctor', 'lab', 'pharmacy', 'manufacturer'] as const;
type LicenceType = (typeof TYPES)[number];
export const AUTHORITY: Record<LicenceType, string> = {
  doctor: 'Tamil Nadu Medical Council', lab: 'TN Clinical Establishments Authority', pharmacy: 'Tamil Nadu Drugs Control', manufacturer: 'Tamil Nadu Drugs Control',
};

const COLUMNS = [
  { key: 'licence_type', title: 'licence_type', hint: 'doctor | lab | pharmacy | manufacturer', width: 16 },
  { key: 'holder_did', title: 'holder_did', hint: 'did:sethu:…', width: 44 },
  { key: 'holder_name', title: 'holder_name', hint: 'Name on the register', width: 28 },
  { key: 'licence_no', title: 'licence_no', hint: 'Registration / licence no.', width: 20 },
  { key: 'valid_until', title: 'valid_until', hint: 'YYYY-MM-DD', width: 14 },
  { key: 'authority', title: 'authority', hint: 'Optional — defaults by type', width: 32 },
  { key: 'qualification', title: 'qualification', hint: 'Doctors (required)', width: 22 },
  { key: 'specialty', title: 'specialty', hint: 'Doctors', width: 18 },
  { key: 'address', title: 'address', hint: 'Labs, pharmacies, manufacturers (required)', width: 36 },
  { key: 'gstin', title: 'gstin', hint: '15 capital letters / digits', width: 18 },
] as const;
type Key = (typeof COLUMNS)[number]['key'];

interface BulkRow {
  line: number;
  data: Record<Key, string>;
  errors: string[];
  state: 'ready' | 'invalid' | 'adding' | 'added' | 'failed';
  message?: string;
}

const cellText = (v: unknown): string => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
};

function validate(d: Record<Key, string>, seenDids: Set<string>): string[] {
  const e: string[] = [];
  if (!TYPES.includes(d.licence_type as LicenceType)) e.push('licence_type must be doctor, lab, pharmacy or manufacturer');
  if (!/^did:sethu:[0-9a-f]{32}$/i.test(d.holder_did) && !/^did:[a-z0-9]+:.+/i.test(d.holder_did)) e.push('holder_did is not a DID');
  else if (seenDids.has(d.holder_did.toLowerCase())) e.push('holder_did appears twice in this file');
  if (!d.holder_name) e.push('holder_name is missing');
  if (!d.licence_no) e.push('licence_no is missing');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.valid_until)) e.push('valid_until must be YYYY-MM-DD');
  else if (d.valid_until <= new Date().toISOString().slice(0, 10)) e.push('valid_until must be in the future');
  if (d.licence_type === 'doctor' && !d.qualification) e.push('doctors need a qualification');
  if (d.licence_type && d.licence_type !== 'doctor' && !d.address) e.push('premises address is missing');
  if (d.gstin && !/^[0-9A-Z]{15}$/.test(d.gstin)) e.push('gstin must be 15 capital letters or digits');
  return e;
}

export async function downloadTemplate() {
  const header = COLUMNS.map((c) => ({ value: c.title, fontWeight: 'bold' as const }));
  const hints = COLUMNS.map((c) => ({ value: c.hint, fontStyle: 'italic' as const, color: '#667085' }));
  const sample = ['doctor', 'did:sethu:00000000000000000000000000000000', 'Dr. Example Name', 'TNMC-12345', '2030-03-31', '', 'MBBS, MD (General Medicine)', 'General Medicine', '', '']
    .map((value) => ({ value }));
  await writeXlsxFile([header, hints, sample], { columns: COLUMNS.map((c) => ({ width: c.width })) }).toFile('meditrust-licences-template.xlsx');
}

export function LicenceBulk({ onFinished }: { onFinished: () => void }) {
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [err, setErr] = useState<unknown>(null);
  const [running, setRunning] = useState(false);

  const onFile = async (file?: File) => {
    if (!file) return;
    setErr(null); setRows([]); setFileName(file.name);
    try {
      const sheet = await readSheet(file);
      if (!sheet.length) throw new Error('The sheet is empty.');
      const head = sheet[0].map((c) => cellText(c).toLowerCase().replace(/\s+/g, '_'));
      const missing = ['licence_type', 'holder_did', 'holder_name', 'licence_no', 'valid_until'].filter((k) => !head.includes(k));
      if (missing.length) throw new Error(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template for the right headings.`);
      const seen = new Set<string>();
      const out: BulkRow[] = [];
      sheet.slice(1).forEach((r, i) => {
        const d = Object.fromEntries(COLUMNS.map((c) => [c.key, cellText(r[head.indexOf(c.key)])])) as Record<Key, string>;
        if (!d.holder_did && !d.holder_name && !d.licence_no) return; // blank or hint row
        if (/^did:sethu:\.\.\.|^did:sethu:…/.test(d.holder_did)) return;
        d.licence_type = d.licence_type.toLowerCase();
        d.gstin = d.gstin.toUpperCase();
        const errors = validate(d, seen);
        if (d.holder_did) seen.add(d.holder_did.toLowerCase());
        out.push({ line: i + 2, data: d, errors, state: errors.length ? 'invalid' : 'ready' });
      });
      if (!out.length) throw new Error('No licence rows found under the heading row.');
      if (out.length > 500) throw new Error('Up to 500 licences per file. Split the sheet and upload in parts.');
      setRows(out);
    } catch (e) { setErr(e); }
  };

  const ready = rows.filter((r) => r.state === 'ready');
  const add = async () => {
    setRunning(true);
    for (const r of ready) {
      setRows((rs) => rs.map((x) => (x.line === r.line ? { ...x, state: 'adding' } : x)));
      const d = r.data;
      try {
        await api.issueLicence({
          holderDid: d.holder_did, licenceType: d.licence_type as LicenceType, holderName: d.holder_name, licenceNo: d.licence_no,
          authority: d.authority || AUTHORITY[d.licence_type as LicenceType], validUntil: d.valid_until,
          ...(d.qualification ? { qualification: d.qualification } : {}), ...(d.specialty ? { specialty: d.specialty } : {}),
          ...(d.address ? { address: d.address } : {}), ...(d.gstin ? { gstin: d.gstin } : {}),
        });
        setRows((rs) => rs.map((x) => (x.line === r.line ? { ...x, state: 'added' } : x)));
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not add this licence';
        setRows((rs) => rs.map((x) => (x.line === r.line ? { ...x, state: 'failed', message } : x)));
      }
    }
    setRunning(false);
    onFinished();
  };

  const added = rows.filter((r) => r.state === 'added').length;
  const failed = rows.filter((r) => r.state === 'failed').length;
  const invalid = rows.filter((r) => r.state === 'invalid').length;
  const done = !running && rows.length > 0 && ready.length === 0 && (added + failed) > 0;

  return (
    <div className="mt-stack">
      <p className="mt-hint">One row per licence. Required: licence_type, holder_did, holder_name, licence_no, valid_until; doctors also need a qualification, everyone else a premises address. Up to 500 rows per file. Register photos are added one by one.</p>
      <Row>
        <Button variant="secondary" onClick={() => void downloadTemplate().catch(setErr)}>Download Excel template</Button>
        <label className="mt-btn mt-btn-primary" style={{ cursor: 'pointer' }}>
          {fileName ? 'Choose another file' : 'Upload Excel file'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden disabled={running}
            onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </Row>
      {err ? <ErrorNotice error={err} /> : null}
      {rows.length > 0 && (
        <>
          {done ? (
            <ResultBanner status={failed ? 'pending' : 'verified'} title={`${added} licence${added === 1 ? '' : 's'} added`}
              detail={[failed && `${failed} failed`, invalid && `${invalid} skipped (fix and upload again)`].filter(Boolean).join(' · ') || 'All rows added on Sethu.'} />
          ) : (
            <ResultBanner tone={invalid ? 'warn' : 'info'} title={`${fileName}: ${rows.length} row${rows.length === 1 ? '' : 's'}`}
              detail={`${ready.length} ready${invalid ? ` · ${invalid} with problems (they will be skipped)` : ''}`} />
          )}
          <DataTable rows={rows} columns={[
            { header: 'Row', cell: (r) => r.line },
            { header: 'Holder', cell: (r) => <><strong>{r.data.holder_name || '—'}</strong><div className="mt-hint">{r.data.licence_type} · {r.data.licence_no}</div></> },
            { header: 'DID', cell: (r) => <span className="mt-mono">{r.data.holder_did ? `${r.data.holder_did.slice(0, 22)}…` : '—'}</span> },
            { header: 'Valid until', cell: (r) => r.data.valid_until },
            { header: 'Status', cell: (r) => (
              <>
                <StatusBadge status={{ ready: 'pending', invalid: 'failed', adding: 'pending', added: 'active', failed: 'failed' }[r.state]}>
                  {{ ready: 'Ready', invalid: 'Needs fixing', adding: 'Adding…', added: 'Added', failed: 'Failed' }[r.state]}
                </StatusBadge>
                {(r.errors.length > 0 || r.message) && <div className="mt-hint">{r.message ?? r.errors.join('; ')}</div>}
              </>
            ) },
          ]} />
          {!done && (
            <Row>
              <Button loading={running} disabled={!ready.length} onClick={() => void add()}>
                {running ? `Adding ${added + failed + 1} of ${ready.length + added + failed}…` : `Add ${ready.length} licence${ready.length === 1 ? '' : 's'}`}
              </Button>
              {!running && <Button variant="ghost" onClick={() => { setRows([]); setFileName(''); }}>Clear</Button>}
            </Row>
          )}
        </>
      )}
    </div>
  );
}
