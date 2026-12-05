/**
 * SD-JWT helpers. decodeCredential() reads both real Sethu credentials and our mock ones:
 *   <issuer-signed JWT>~<disclosure>~...~[<key-binding JWT>]
 * A disclosure is base64url(JSON [salt, name, value]); its digest base64url(sha256(disclosure))
 * appears in the payload's _sd array. A plain VC-JWT has no "~".
 */
import { createHash } from 'node:crypto';

// JWT and W3C VC 2.0 envelope fields: never claims.
const RESERVED = new Set(['iss', 'sub', 'iat', 'exp', 'nbf', 'jti', 'vct', 'cnf', '_sd', '_sd_alg', 'status', 'type', 'vc', '@context', 'credentialSchema', 'credentialStatus',
  'credentialSubject', 'id', 'issuer', 'validFrom', 'validUntil', 'issuanceDate', 'expirationDate', 'proof', 'evidence', 'termsOfUse']);

export const b64uJson = (v: unknown): string => Buffer.from(JSON.stringify(v)).toString('base64url');
export const parseB64uJson = <T = Record<string, unknown>>(s: string): T => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as T;
export const digestOf = (disclosure: string): string => createHash('sha256').update(disclosure).digest('base64url');

export interface DecodedCredential {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  jwt: string;
  disclosures: { raw: string; name: string; value: unknown }[];
  kbJwt?: string;
  /** Always-shown claims plus every disclosed claim. */
  claims: Record<string, unknown>;
  issuer?: string;
  holder?: string;
  schemaId?: string;
  credentialId?: string;
  /** ISO, from iat or validFrom. */
  issuedAt?: string;
  /** ISO, from exp or validUntil. */
  validUntil?: string;
}

export function decodeCredential(credential: string): DecodedCredential {
  const parts = credential.split('~');
  const jwt = parts[0];
  const segs = jwt.split('.');
  if (segs.length !== 3) throw new Error('Not a JWT');
  const header = parseB64uJson(segs[0]);
  const payload = parseB64uJson(segs[1]);
  let kbJwt: string | undefined;
  const rest = parts.slice(1);
  if (rest.length && rest[rest.length - 1] && rest[rest.length - 1].split('.').length === 3) kbJwt = rest.pop();
  const disclosures = rest.filter(Boolean).map((raw) => {
    const arr = parseB64uJson<unknown[]>(raw);
    return { raw, name: String(arr[1]), value: arr[2] };
  });
  const base: Record<string, unknown> = {};
  // VC-JWT keeps the subject under vc; Sethu's SD-JWT (VC 2.0) keeps it at the top level.
  const vc = payload.vc as { credentialSubject?: Record<string, unknown> } | undefined;
  const subject = vc?.credentialSubject ?? (payload.credentialSubject as Record<string, unknown> | undefined);
  for (const [k, v] of Object.entries(subject ?? {})) if (k !== 'id' && k !== '_sd') base[k] = v;
  for (const [k, v] of Object.entries(payload)) if (!RESERVED.has(k)) base[k] = v;
  for (const d of disclosures) base[d.name] = d.value;
  return {
    header, payload, jwt, disclosures, kbJwt, claims: base,
    issuer: didIn(payload.iss) ?? didIn((payload.vc as { issuer?: unknown } | undefined)?.issuer) ?? didIn(payload.issuer),
    holder: (payload.sub as string | undefined) ?? didIn(subject?.id) ?? ((payload.cnf as { kid?: string } | undefined)?.kid),
    schemaId: schemaIn(payload),
    credentialId: (payload.jti as string | undefined) ?? (typeof payload.id === 'string' ? payload.id : undefined),
    issuedAt: isoTime(payload.iat) ?? isoTime(payload.validFrom) ?? isoTime(payload.issuanceDate),
    validUntil: isoTime(payload.exp) ?? isoTime(payload.validUntil) ?? isoTime(payload.expirationDate),
  };
}

/** A DID from "did:…", { id: "did:…" } or a URL ending in a DID. */
function didIn(v: unknown): string | undefined {
  const s = typeof v === 'string' ? v : v && typeof v === 'object' ? (v as { id?: unknown }).id : undefined;
  const m = typeof s === 'string' ? /did:[a-z0-9]+:[A-Za-z0-9._:%-]+/.exec(s) : null;
  return m?.[0];
}
/** Our schema id, wherever this issuer put it (vct, schema_id, credentialSchema.id, or a URL ending in it). */
function schemaIn(p: Record<string, unknown>): string | undefined {
  const vc = p.vc as { credentialSchema?: { id?: string } | { id?: string }[] } | undefined;
  const cs = vc?.credentialSchema ?? (p.credentialSchema as { id?: string } | { id?: string }[] | undefined);
  const cands = [p.schema_id, p.vct, ...(Array.isArray(cs) ? cs.map((x) => x.id) : [cs?.id])].filter((x): x is string => typeof x === 'string');
  for (const c of cands) { const m = /sudophish-[a-z]+-v\d+/.exec(c); if (m) return m[0]; }
  return cands[0];
}

/** A JWT time (seconds or milliseconds) or an ISO string, as ISO; undefined when unreadable. */
export function isoTime(v: unknown): string | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v > 1e12 ? v : v * 1000).toISOString();
  if (typeof v === 'string' && v) { const d = new Date(/^\d+$/.test(v) ? Number(v) * (v.length > 12 ? 1 : 1000) : v); if (!Number.isNaN(d.getTime())) return d.toISOString(); }
  return undefined;
}
