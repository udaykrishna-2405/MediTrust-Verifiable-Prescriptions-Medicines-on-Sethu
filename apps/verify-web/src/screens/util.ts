import { useParams } from 'react-router-dom';
import { decodeQr, type QrKind, type QrPayloads } from '@meditrust/shared';

const SEG: Record<string, QrKind> = { p: 'pack', d: 'doc', o: 'ord', t: 'org', r: 'rec' };

/** Decode the :payload of /p /d /o /t. Throws a readable error for a damaged link. */
export function usePayload<K extends QrKind>(kind: K): { payload: QrPayloads[K] | null; raw: string; error: Error | null } {
  const { payload = '' } = useParams();
  const seg = Object.keys(SEG).find((s) => SEG[s] === kind)!;
  try {
    const d = decodeQr(`/${seg}/${payload}`);
    if (d.kind !== kind) throw new Error('Wrong kind of code');
    return { payload: d.payload as QrPayloads[K], raw: `mt:${kind}:${payload}`, error: null };
  } catch {
    return { payload: null, raw: '', error: new Error('This link is damaged or is not a MediTrust code.') };
  }
}
