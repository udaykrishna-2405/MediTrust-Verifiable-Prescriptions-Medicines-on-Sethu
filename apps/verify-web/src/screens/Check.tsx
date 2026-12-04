import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { decodeQr } from '@meditrust/shared';
import { Card, ErrorNotice, Page, Scanner } from '@meditrust/ui';

/** Scan any MediTrust QR and jump to the right check. */
export function Check() {
  const nav = useNavigate();
  const [err, setErr] = useState<unknown>(null);
  const onScan = (t: string) => {
    setErr(null);
    try {
      const { kind } = decodeQr(t);
      const seg = { pack: 'p', doc: 'd', ord: 'o', org: 't', rec: 'r' }[kind as string];
      if (!seg) throw new Error(kind === 'req' || kind === 'pat' ? 'Open this in the MediTrust vault app.' : 'Unknown code');
      const body = t.trim().startsWith('mt:') ? t.trim().split(':')[2] : t.trim().split('/').filter(Boolean).pop();
      nav(`/${seg}/${body}`);
    } catch (x) { setErr(x); }
  };
  return (
    <Page title="Is it genuine?" subtitle="Scan a medicine pack, a Doctor QR, a prescription, a lab report or bill, or a pharmacy or lab counter. No sign-in needed.">
      {err ? <ErrorNotice error={err} /> : null}
      <Card><Scanner onScan={onScan} /></Card>
    </Page>
  );
}
