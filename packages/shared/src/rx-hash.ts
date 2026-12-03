/**
 * Prescription content hash (decision 008). Owner: M4; M1 shows the hash, M3 and the regulator
 * re-check it.
 *
 * The doctor's passkey assertion signs `content_hash` (WebAuthn challenge = its 32 bytes). The
 * hospital's Prescription VC carries the same `content_hash`, so the hospital's signature ties the
 * doctor's approval to exactly these claims. (Stretch v2: a DID proof from the doctor's DID with
 * nonce = content_hash.)
 *
 * content_hash = sha256( canonicalJson({
 *   v: 1, issuer_did, holder_did, prescriber_did, issued_at, salt, claims
 * }) )
 * where `claims` = every Prescription claim except the four below, with keys sorted.
 *
 * Anyone holding all claims (the patient, the hospital, the regulator with the patient's consent)
 * can recompute it. A pharmacy sees only disclosed fields, so it relies on the hospital signature
 * for the link and checks that the doctor signed the same hash. The random salt stops anyone from
 * guessing hidden fields (such as the diagnosis) by hashing candidates.
 */
import type { PrescriptionClaims } from './credentials';

/** Claims that are outputs of the hashing step or added after it, so never part of the input. */
export const RX_HASH_EXCLUDED = ['content_hash', 'content_salt', 'doctor_authz_id', 'pdf_cid'] as const;

export type RxHashClaims = Omit<PrescriptionClaims, (typeof RX_HASH_EXCLUDED)[number]>;

export interface RxHashInput {
  issuerDid: string; // hospital DID
  holderDid: string; // patient DID
  prescriberDid: string; // doctor DID
  issuedAt: string; // ISO 8601 UTC, same as claims.issued_at
  salt: string; // 64 hex chars
  claims: RxHashClaims;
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

export function rxCanonicalContent(input: RxHashInput): string {
  const claims: Record<string, unknown> = { ...input.claims };
  for (const k of RX_HASH_EXCLUDED) delete claims[k];
  if (claims.prescriber_did !== input.prescriberDid) throw new Error('prescriber_did mismatch');
  if (claims.issued_at !== input.issuedAt) throw new Error('issued_at mismatch');
  if (!/^[0-9a-f]{64}$/.test(input.salt)) throw new Error('salt must be 64 lowercase hex chars');
  return canonicalJson({
    v: 1,
    issuer_did: input.issuerDid,
    holder_did: input.holderDid,
    prescriber_did: input.prescriberDid,
    issued_at: input.issuedAt,
    salt: input.salt,
    claims,
  });
}

export async function rxContentHash(input: RxHashInput): Promise<string> {
  const data = new TextEncoder().encode(rxCanonicalContent(input));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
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
