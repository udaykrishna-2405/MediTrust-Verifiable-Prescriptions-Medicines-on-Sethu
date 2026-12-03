/**
 * QR payload codecs (docs/06 §6). Format: `mt:<kind>:<base64url(JSON)>`.
 * Works in browsers and Node 20 (uses TextEncoder, btoa/atob).
 */

export interface ReqPayload { v: 1; rid: string; api: string }
export interface PatPayload { v: 1; did: string }
export interface DocPayload { v: 1; sid: string }
export interface PackPayload { v: 1; s: string; b: string; p: string[] }

export interface QrPayloads {
  req: ReqPayload;
  pat: PatPayload;
  doc: DocPayload;
  pack: PackPayload;
}
export type QrKind = keyof QrPayloads;

const PREFIX = 'mt:';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeQr<K extends QrKind>(kind: K, payload: QrPayloads[K]): string {
  return `${PREFIX}${kind}:${toBase64Url(JSON.stringify(payload))}`;
}

/**
 * Decode a scanned string. Accepts the raw `mt:` form or a verify-web URL whose last path
 * segment is the base64url payload (`/p/<payload>` for packs, `/d/<payload>` for doctors).
 */
export function decodeQr(scanned: string): { kind: QrKind; payload: QrPayloads[QrKind] } {
  const text = scanned.trim();
  if (text.startsWith(PREFIX)) {
    const [, kind, data] = text.split(':');
    if (!kind || !data || !isKind(kind)) throw new Error('Unknown MediTrust QR');
    return { kind, payload: JSON.parse(fromBase64Url(data)) };
  }
  const match = text.match(/\/(p|d)\/([A-Za-z0-9_-]+)\/?$/);
  if (match) {
    const kind: QrKind = match[1] === 'p' ? 'pack' : 'doc';
    return { kind, payload: JSON.parse(fromBase64Url(match[2])) };
  }
  throw new Error('Not a MediTrust QR');
}

/** URL a normal phone camera opens for pack and doctor QRs. */
export function verifyWebUrl(baseUrl: string, kind: 'pack' | 'doc', payload: PackPayload | DocPayload): string {
  const segment = kind === 'pack' ? 'p' : 'd';
  return `${baseUrl.replace(/\/$/, '')}/${segment}/${toBase64Url(JSON.stringify(payload))}`;
}

function isKind(k: string): k is QrKind {
  return k === 'req' || k === 'pat' || k === 'doc' || k === 'pack';
}
