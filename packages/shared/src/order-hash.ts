/**
 * Doctor order content hash (decisions 008, 010). The doctor app shows the short hash, the
 * backend recomputes it before issuing, and the regulator can re-check it later.
 *
 * The doctor's passkey assertion signs `content_hash` (WebAuthn challenge = its 32 bytes). The
 * order credential is issued by the doctor's own DID and carries the same `content_hash`, so the
 * Sethu signature and the passkey approval both cover exactly these claims.
 *
 * content_hash = sha256( canonicalJson({ v: 1, issuer_did, holder_did, issued_at, salt, claims }) )
 * where `claims` = every order claim except the three below, with keys sorted at every level.
 *
 * Anyone holding all claims (the patient, the doctor, the regulator with consent) can recompute
 * it. A pharmacy or lab sees only the disclosed fields, so it relies on the Sethu signature. The
 * random salt stops anyone from guessing hidden fields (such as the diagnosis) by hashing guesses.
 */
import type { OrderClaims } from './credentials';

/** Outputs of the hashing step, so never part of its input. */
export const ORDER_HASH_EXCLUDED = ['content_hash', 'content_salt', 'doctor_authz_id'] as const;

export type OrderHashClaims = Omit<OrderClaims, (typeof ORDER_HASH_EXCLUDED)[number]>;

export interface OrderHashInput {
  issuerDid: string; // the doctor's own DID
  holderDid: string; // patient DID
  issuedAt: string; // ISO 8601 UTC, same as claims.issued_at
  salt: string; // 64 hex chars
  claims: OrderHashClaims;
}

/** Deterministic JSON: object keys sorted at every level, no whitespace, undefined dropped. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function orderCanonicalContent(input: OrderHashInput): string {
  const claims: Record<string, unknown> = { ...input.claims };
  for (const k of ORDER_HASH_EXCLUDED) delete claims[k];
  if (claims.issued_at !== input.issuedAt) throw new Error('issued_at mismatch');
  if (!/^[0-9a-f]{64}$/.test(input.salt)) throw new Error('salt must be 64 lowercase hex chars');
  return canonicalJson({
    v: 1,
    issuer_did: input.issuerDid,
    holder_did: input.holderDid,
    issued_at: input.issuedAt,
    salt: input.salt,
    claims,
  });
}

export async function orderContentHash(input: OrderHashInput): Promise<string> {
  return sha256Hex(orderCanonicalContent(input));
}

/** sha256 of a UTF-8 string, lowercase hex. Also used for Sethu asset metadata_hash (add "0x"). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** WebAuthn challenge bytes for a content hash: the 32 raw bytes of the hash. */
export function challengeFromHash(contentHash: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/.test(contentHash)) throw new Error('Bad content hash');
  return Uint8Array.from(contentHash.match(/../g)!, (h) => parseInt(h, 16));
}

/** Random 32-byte hex salt. */
export function newContentSalt(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
