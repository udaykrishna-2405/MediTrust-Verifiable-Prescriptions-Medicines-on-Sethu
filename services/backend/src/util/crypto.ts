/** Small crypto helpers (Node). */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { config } from '../config';

export const sha256Hex = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');
export const b64u = (buf: Buffer | Uint8Array): string => Buffer.from(buf).toString('base64url');
export const fromB64u = (s: string): Buffer => Buffer.from(s, 'base64url');
export const randomToken = (bytes = 32): string => b64u(randomBytes(bytes));
export const randomHex = (bytes = 32): string => randomBytes(bytes).toString('hex');

const serverKey = createHash('sha256').update(`meditrust:${config.SERVER_SECRET}`).digest();

/** AES-256-GCM. Output: iv(12) || ciphertext || tag(16). */
export function encrypt(plain: Buffer | string, key: Buffer = serverKey): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(typeof plain === 'string' ? Buffer.from(plain) : plain), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]);
}
export function decrypt(blob: Buffer, key: Buffer = serverKey): Buffer {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(blob.length - 16);
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(blob.subarray(12, blob.length - 16)), d.final()]);
}
export const encryptJson = (v: unknown): Buffer => encrypt(JSON.stringify(v));
export const decryptJson = <T>(b: Buffer): T => JSON.parse(decrypt(b).toString('utf8')) as T;

export const emailHash = (email: string): string => sha256Hex(`${email.trim().toLowerCase()}|${config.EMAIL_PEPPER}`);

/** scrypt password hash: scrypt$<salt>$<hash> */
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt$${b64u(salt)}$${b64u(scryptSync(pw, salt, 32))}`;
}
export function checkPassword(pw: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = fromB64u(hash);
  const got = scryptSync(pw, fromB64u(salt), want.length);
  return timingSafeEqual(want, got);
}

/** Deterministic JSON (sorted keys) — same rule as packages/shared canonicalJson. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const e = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${e.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

/** Server-sealed approval of an order by a signed-in doctor: HMAC-SHA256 under a key derived from SERVER_SECRET. */
export function approvalSeal(parts: string[]): string {
  const key = createHash('sha256').update(`meditrust-approval|${config.SERVER_SECRET}`).digest();
  return createHmac('sha256', key).update(parts.join('|')).digest('hex');
}

/** Token behind a Record Verification QR: the credential id, sealed so ids cannot be guessed or enumerated. */
export function recordToken(credentialId: string): string {
  const id = Buffer.from(credentialId, 'utf8').toString('base64url');
  const key = createHash('sha256').update(`meditrust-record-qr|${config.SERVER_SECRET}`).digest();
  return `${id}.${createHmac('sha256', key).update(credentialId).digest('base64url').slice(0, 22)}`;
}
/** The credential id inside a record token, or null if the seal does not match. */
export function recordIdFromToken(token: string): string | null {
  const [id] = token.split('.');
  if (!id) return null;
  const credentialId = Buffer.from(id, 'base64url').toString('utf8');
  const want = Buffer.from(recordToken(credentialId)); const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got) ? credentialId : null;
}
