/**
 * QR payload codecs (docs/06 §6). Format: `mt:<kind>:<base64url(JSON)>`.
 * Works in browsers and Node 20 (uses TextEncoder, btoa/atob).
 *
 * Two doctor-related QRs, deliberately separate:
 * - `doc` — permanent Doctor Identity QR. Holds only the doctor's DID. Scanning shows the live
 *   licence status (T1); "Confirm in person" asks the doctor's app for a fresh proof.
 * - `ord` — unique Order Verification QR printed on a prescription or test slip. Holds a random
 *   verify token for one doctor order. Scanning shows authenticity, the doctor's licence status
 *   and fill status, never the drug, tests, diagnosis or patient (T2).
 */

export interface ReqPayload { v: 1; rid: string; api: string }
export interface PatPayload { v: 1; did: string }
/** Permanent Doctor Identity QR. `did` = the doctor's own DID. */
export interface DocPayload { v: 1; did: string }
/** Order Verification QR. `t` = 128-bit random verify token (base64url), not the order_id. */
export interface OrdPayload { v: 1; t: string }
export interface PackPayload { v: 1; s: string; b: string; p: string[] }
/** "Trusted by MediTrust" counter QR of a pharmacy, lab or manufacturer. Holds only its DID. */
export interface OrgPayload { v: 1; did: string }
/** Record Verification QR on a lab report, receipt or invoice. `t` = server-signed token for one record. */
export interface RecPayload { v: 1; t: string }

export interface QrPayloads {
  req: ReqPayload;
  pat: PatPayload;
  doc: DocPayload;
  ord: OrdPayload;
  pack: PackPayload;
  org: OrgPayload;
  rec: RecPayload;
}
export type QrKind = keyof QrPayloads;

/** Kinds a normal phone camera opens in verify-web, and their URL segment. */
const URL_SEGMENTS = { pack: 'p', doc: 'd', ord: 'o', org: 't', rec: 'r' } as const;
type UrlKind = keyof typeof URL_SEGMENTS;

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
 * segment is the base64url payload: `/p/` pack, `/d/` doctor identity, `/o/` doctor order, `/t/` trusted counter, `/r/` issued record.
 */
export function decodeQr(scanned: string): { kind: QrKind; payload: QrPayloads[QrKind] } {
  const text = scanned.trim();
  if (text.startsWith(PREFIX)) {
    const [, kind, data] = text.split(':');
    if (!kind || !data || !isKind(kind)) throw new Error('Unknown MediTrust QR');
    return { kind, payload: JSON.parse(fromBase64Url(data)) };
  }
  const match = text.match(/\/(p|d|o|t|r)\/([A-Za-z0-9_-]+)\/?$/);
  if (match) {
    const kind = (Object.keys(URL_SEGMENTS) as UrlKind[]).find((k) => URL_SEGMENTS[k] === match[1])!;
    return { kind, payload: JSON.parse(fromBase64Url(match[2])) };
  }
  throw new Error('Not a MediTrust QR');
}

/** URL a normal phone camera opens for pack, doctor identity and order QRs. */
export function verifyWebUrl<K extends UrlKind>(baseUrl: string, kind: K, payload: QrPayloads[K]): string {
  return `${baseUrl.replace(/\/$/, '')}/${URL_SEGMENTS[kind]}/${toBase64Url(JSON.stringify(payload))}`;
}

function isKind(k: string): k is QrKind {
  return k === 'req' || k === 'pat' || k === 'doc' || k === 'ord' || k === 'pack' || k === 'org' || k === 'rec';
}
