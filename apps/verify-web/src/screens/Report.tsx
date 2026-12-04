import { useState } from 'react';
import { Button, ResultBanner, Row, TextAreaField } from '@meditrust/ui';
import { api } from '../api';

/** Report something suspicious to the regulator. Anonymous; optional location. */
export function Report({ kind, refId }: { kind: 'doctor' | 'pack' | 'pharmacy' | 'lab'; refId: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (sent) return <ResultBanner status="verified" title="Reported" detail="The regulator sees this on their alerts page." />;
  if (!open) return <Row><Button variant="ghost" onClick={() => setOpen(true)}>Report a problem</Button></Row>;
  const send = async () => {
    setBusy(true);
    try { await api.createReport({ kind, ref: refId, ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}) }); setSent(true); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-stack">
      <TextAreaField label="What happened? (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <Row><Button variant="danger" loading={busy} onClick={() => void send()}>Send report</Button><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></Row>
    </div>
  );
}
