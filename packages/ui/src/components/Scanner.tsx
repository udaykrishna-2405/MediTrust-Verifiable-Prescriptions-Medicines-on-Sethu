/** QR scanner used by every app: camera (html5-qrcode) plus a "Paste code" fallback. */
import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Button } from './Button';
import { TextField } from './Field';

export interface ScannerProps {
  onScan: (text: string) => void;
  /** Shown above the camera, e.g. "Scan the patient's Order QR". */
  label?: string;
  pasteLabel?: string;
}

export function Scanner({ onScan, label = 'Scan a QR code', pasteLabel = 'Or paste the code' }: ScannerProps) {
  const id = `qr-${useId().replace(/:/g, '')}`;
  const ref = useRef<Html5Qrcode | null>(null);
  const [on, setOn] = useState(false);
  const [pasted, setPasted] = useState('');
  const [err, setErr] = useState('');

  const stop = async () => {
    const s = ref.current;
    ref.current = null;
    setOn(false);
    if (s) { try { await s.stop(); s.clear(); } catch { /* already stopped */ } }
  };
  useEffect(() => () => { void stop(); }, []);

  const start = async () => {
    setErr('');
    try {
      const s = new Html5Qrcode(id, { verbose: false });
      ref.current = s;
      setOn(true);
      await s.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text) => { void stop(); onScan(text); }, () => undefined);
    } catch {
      setOn(false);
      setErr('Camera not available. Allow camera access, or paste the code below.');
    }
  };

  return (
    <div className="mt-stack">
      <p className="mt-label">{label}</p>
      <div id={id} className="mt-scanner" />
      {on ? <Button variant="secondary" onClick={() => void stop()}>Stop camera</Button> : <Button onClick={() => void start()}>Open camera</Button>}
      {err && <p className="mt-error" role="alert">{err}</p>}
      <form className="mt-row" onSubmit={(e) => { e.preventDefault(); if (pasted.trim()) { onScan(pasted.trim()); setPasted(''); } }}>
        <div style={{ flex: 1, minWidth: 200 }}><TextField label={pasteLabel} placeholder="mt:… or a verify link" value={pasted} onChange={(e) => setPasted(e.target.value)} /></div>
        <Button type="submit" variant="secondary">Use code</Button>
      </form>
    </div>
  );
}
