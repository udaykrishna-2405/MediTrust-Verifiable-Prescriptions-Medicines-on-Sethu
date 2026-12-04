/**
 * Sign-in (decision 011, demo variant): step 1 email + password, step 2 passkey.
 * Every role may skip passkey setup at sign-in and add one later from Profile. Doctors need one
 * before signing an order or answering a live check (passkey_required marks the signing roles).
 * Sessions are random bearer tokens; only their sha256 is stored.
 */
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { LoginSchema, PasskeyRegisterSchema, PasskeySkipSchema, PasskeyVerifySchema, RegisterPatientSchema, type AuthResult, type User } from '@meditrust/shared';
import { config, corsOrigins } from '../config';
import { one, q } from '../db';
import { audit } from '../audit';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { b64u, checkPassword, decrypt, emailHash, encrypt, hashPassword, randomToken, sha256Hex } from '../util/crypto';
import { issueHealthId } from '../modules/healthid';

export type Role = 'patient' | 'doctor' | 'lab' | 'pharmacist' | 'regulator' | 'manufacturer';
export interface Account {
  id: string; role: Role; did: string; display_name: string | null; display_name_enc: Buffer | null;
  org_name: string | null; passkey_required: boolean;
}

declare module 'express-serve-static-core' {
  interface Request { account?: Account }
}

export const displayName = (a: Account): string =>
  a.display_name ?? (a.display_name_enc ? decrypt(a.display_name_enc).toString('utf8') : 'User');

export async function toUser(a: Account): Promise<User> {
  const n = await one<{ n: string }>('SELECT count(*)::text AS n FROM webauthn_credentials WHERE account_id = $1', [a.id]);
  return { id: a.id, role: a.role, displayName: displayName(a), did: a.did, ...(a.org_name ? { orgName: a.org_name } : {}), hasPasskey: Number(n?.n ?? 0) > 0 };
}

// ---------- middleware ----------

async function accountFromToken(req: Request): Promise<Account | undefined> {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return undefined;
  return one<Account>(
    `SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256Hex(h.slice(7).trim())],
  );
}

/** Requires a valid session; optionally restricts roles. */
export const requireAuth = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  accountFromToken(req).then((a) => {
    if (!a) return next(Object.assign(new Error('auth'), { status: 401 })) ;
    if (roles.length && !roles.includes(a.role)) return next(Object.assign(new Error('role'), { status: 403 }));
    req.account = a;
    next();
  }).catch(next);
};
/** Attaches the account if a valid token is present; never fails. */
export const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
  accountFromToken(req).then((a) => { req.account = a; next(); }).catch(() => next());
};
/** Converts the plain errors above into ApiErrors (registered once in app.ts). */
export function authErrors(err: unknown, _req: Request, _res: Response, next: NextFunction) {
  const s = (err as { status?: number })?.status;
  if (s === 401 && (err as Error).message === 'auth') return fail(401, 'UNAUTHENTICATED');
  if (s === 403 && (err as Error).message === 'role') return fail(403, 'FORBIDDEN');
  next(err);
}

// ---------- passkeys (shared with orders and doctor checks) ----------

export interface StoredPasskey { credential_id: string; public_key: Buffer; counter: string; transports: string[]; bound_did: string }

export const passkeysOf = (accountId: string) =>
  q<StoredPasskey>('SELECT credential_id, public_key, counter::text, transports, bound_did FROM webauthn_credentials WHERE account_id = $1', [accountId]);

/** Verifies an assertion against one of the account's passkeys; updates the counter. */
export async function verifyAssertion(accountId: string, assertion: unknown, expectedChallenge: string, boundDid?: string) {
  const resp = assertion as AuthenticationResponseJSON;
  if (!resp || typeof resp.id !== 'string') fail(400, 'PASSKEY_INVALID');
  const pk = (await passkeysOf(accountId)).find((p) => p.credential_id === resp.id);
  if (!pk) fail(401, 'PASSKEY_NOT_BOUND');
  if (boundDid && pk!.bound_did !== boundDid) fail(401, 'PASSKEY_NOT_BOUND');
  let verified = false;
  let newCounter = 0;
  try {
    const r = await verifyAuthenticationResponse({
      response: resp, expectedChallenge, expectedOrigin: corsOrigins, expectedRPID: config.WEBAUTHN_RP_ID, requireUserVerification: true,
      credential: { id: pk!.credential_id, publicKey: new Uint8Array(pk!.public_key), counter: Number(pk!.counter), transports: pk!.transports as never },
    });
    verified = r.verified;
    newCounter = r.authenticationInfo.newCounter;
  } catch { verified = false; }
  if (!verified) fail(401, 'PASSKEY_INVALID');
  await q('UPDATE webauthn_credentials SET counter = $2, last_used_at = now() WHERE credential_id = $1', [pk!.credential_id, newCounter]);
  return { credentialId: pk!.credential_id, response: resp };
}

export async function authenticationOptions(accountId: string, challenge?: Uint8Array<ArrayBuffer>) {
  const pks = await passkeysOf(accountId);
  return generateAuthenticationOptions({
    rpID: config.WEBAUTHN_RP_ID, userVerification: 'required',
    allowCredentials: pks.map((p) => ({ id: p.credential_id, transports: p.transports as never })),
    ...(challenge ? { challenge } : {}),
  });
}

// ---------- sign-in flow ----------

async function newSession(a: Account): Promise<string> {
  const token = randomToken();
  await q('INSERT INTO sessions (token_hash, account_id) VALUES ($1, $2)', [sha256Hex(token), a.id]);
  await audit('sign_in', { account: a.id, role: a.role });
  return token;
}

async function registrationOptions(a: Account) {
  const existing = await passkeysOf(a.id);
  return generateRegistrationOptions({
    rpName: config.WEBAUTHN_RP_NAME, rpID: config.WEBAUTHN_RP_ID,
    userName: `${a.role}-${a.id.slice(0, 8)}`, userDisplayName: displayName(a), userID: new TextEncoder().encode(a.id),
    attestationType: 'none', authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    excludeCredentials: existing.map((p) => ({ id: p.credential_id, transports: p.transports as never })),
  });
}

/** Verifies a registration response and stores the passkey, bound to the account's DID. */
async function savePasskey(a: Account, attestation: unknown, challenge: string) {
  let info;
  try {
    const r = await verifyRegistrationResponse({
      response: attestation as RegistrationResponseJSON, expectedChallenge: challenge,
      expectedOrigin: corsOrigins, expectedRPID: config.WEBAUTHN_RP_ID, requireUserVerification: true,
    });
    if (!r.verified) fail(400, 'PASSKEY_INVALID');
    info = r.registrationInfo!;
  } catch (e) {
    if ((e as { code?: string }).code) throw e;
    fail(400, 'PASSKEY_INVALID');
  }
  await q(`INSERT INTO webauthn_credentials (credential_id, account_id, bound_did, public_key, counter, transports) VALUES ($1,$2,$3,$4,$5,$6)`,
    [info!.credential.id, a.id, a.did, Buffer.from(info!.credential.publicKey), info!.credential.counter, info!.credential.transports ?? []]);
  await audit('passkey_added', { account: a.id });
}

async function nextStep(a: Account): Promise<AuthResult> {
  const user = await toUser(a);
  const pendingToken = randomToken();
  if (user.hasPasskey) {
    const options = await authenticationOptions(a.id);
    await q('INSERT INTO pending_logins (token_hash, account_id, next_step, challenge) VALUES ($1,$2,$3,$4)', [sha256Hex(pendingToken), a.id, 'verify_passkey', options.challenge]);
    return { next: 'verify_passkey', user, pendingToken, webauthnOptions: options as never, passkeyRequired: a.passkey_required };
  }
  const options = await registrationOptions(a);
  await q('INSERT INTO pending_logins (token_hash, account_id, next_step, challenge) VALUES ($1,$2,$3,$4)', [sha256Hex(pendingToken), a.id, 'register_passkey', options.challenge]);
  return { next: 'register_passkey', user, pendingToken, webauthnOptions: options as never, passkeyRequired: a.passkey_required };
}

async function takePending(token: string, step: string): Promise<{ a: Account; challenge: string }> {
  const row = await one<Account & { challenge: string; next_step: string }>(
    `DELETE FROM pending_logins p USING accounts a WHERE p.token_hash = $1 AND a.id = p.account_id AND p.expires_at > now()
     RETURNING a.*, p.challenge, p.next_step`, [sha256Hex(token)]);
  if (!row || row.next_step !== step) fail(401, 'PENDING_SESSION_EXPIRED');
  return { a: row!, challenge: row!.challenge };
}

// Very small in-memory brute-force guard: 10 attempts per minute per IP + email.
const attempts = new Map<string, { n: number; t: number }>();
function throttle(key: string) {
  const now = Date.now();
  const e = attempts.get(key);
  if (!e || now - e.t > 60_000) { attempts.set(key, { n: 1, t: now }); return; }
  if (++e.n > 10) fail(429, 'RATE_LIMITED');
}

export const authRouter = Router();

authRouter.post('/api/auth/register', ah(async (req, res) => {
  const b = parse(RegisterPatientSchema, req.body);
  throttle(`reg:${req.ip}`);
  if (await one('SELECT 1 FROM accounts WHERE email_hash = $1', [emailHash(b.email)])) fail(409, 'EMAIL_TAKEN');
  const { did } = await sethu.createDid({ subject_type: 'Human', label: 'patient', role: 'holder' });
  const a = (await one<Account>(
    `INSERT INTO accounts (role, email_hash, password_hash, display_name_enc, did) VALUES ('patient',$1,$2,$3,$4) RETURNING *`,
    [emailHash(b.email), hashPassword(b.password), encrypt(b.displayName), did]))!;
  await issueHealthId({ patientDid: did, name: b.displayName, yearOfBirth: b.yearOfBirth, gender: b.gender, bloodGroup: b.bloodGroup, emergencyContact: b.emergencyContact });
  res.status(201).json(await nextStep(a));
}));

authRouter.post('/api/auth/login', ah(async (req, res) => {
  const b = parse(LoginSchema, req.body);
  throttle(`login:${req.ip}:${emailHash(b.email)}`);
  const a = await one<Account & { password_hash: string }>('SELECT * FROM accounts WHERE email_hash = $1', [emailHash(b.email)]);
  const ok = a ? checkPassword(b.password, a.password_hash) : (checkPassword(b.password, 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false);
  if (!a || !ok) fail(401, 'LOGIN_FAILED');
  res.json(await nextStep(a!));
}));

authRouter.post('/api/auth/passkey/verify', ah(async (req, res) => {
  const b = parse(PasskeyVerifySchema, req.body);
  const { a, challenge } = await takePending(b.pendingToken, 'verify_passkey');
  await verifyAssertion(a.id, b.assertion, challenge);
  res.json({ next: 'done', user: await toUser(a), token: await newSession(a), passkeyRequired: a.passkey_required } satisfies AuthResult);
}));

authRouter.post('/api/auth/passkey/register', ah(async (req, res) => {
  const b = parse(PasskeyRegisterSchema, req.body);
  const { a, challenge } = await takePending(b.pendingToken, 'register_passkey');
  await savePasskey(a, b.attestation, challenge);
  res.json({ next: 'done', user: await toUser(a), token: await newSession(a), passkeyRequired: a.passkey_required } satisfies AuthResult);
}));

authRouter.post('/api/auth/passkey/skip', ah(async (req, res) => {
  const b = parse(PasskeySkipSchema, req.body);
  const { a } = await takePending(b.pendingToken, 'register_passkey');
  await audit('passkey_skipped', { account: a.id, role: a.role });
  res.json({ next: 'done', user: await toUser(a), token: await newSession(a), passkeyRequired: a.passkey_required } satisfies AuthResult);
}));

// Profile: add a passkey while signed in (any role, any time; more than one device is fine).
authRouter.post('/api/auth/passkeys/options', requireAuth(), ah(async (req, res) => {
  const a = req.account!;
  const pendingToken = randomToken();
  const options = await registrationOptions(a);
  await q('INSERT INTO pending_logins (token_hash, account_id, next_step, challenge) VALUES ($1,$2,$3,$4)', [sha256Hex(pendingToken), a.id, 'add_passkey', options.challenge]);
  res.status(201).json({ pendingToken, webauthnOptions: options as never });
}));

authRouter.post('/api/auth/passkeys', requireAuth(), ah(async (req, res) => {
  const b = parse(PasskeyRegisterSchema, req.body);
  const { a, challenge } = await takePending(b.pendingToken, 'add_passkey');
  if (a.id !== req.account!.id) fail(401, 'PENDING_SESSION_EXPIRED');
  await savePasskey(a, b.attestation, challenge);
  res.status(201).json(await toUser(a));
}));

/** Signing actions (orders, live checks) need a passkey on the account. */
export async function requirePasskey(accountId: string) {
  if (!(await passkeysOf(accountId)).length) fail(403, 'PASSKEY_SETUP_REQUIRED');
}

authRouter.get('/api/auth/me', requireAuth(), ah(async (req, res) => { res.json(await toUser(req.account!)); }));

authRouter.post('/api/auth/logout', requireAuth(), ah(async (req, res) => {
  await q('DELETE FROM sessions WHERE token_hash = $1', [sha256Hex(req.headers.authorization!.slice(7).trim())]);
  res.status(204).end();
}));

/** WebAuthn challenge (base64url) for signing a content hash — the 32 raw bytes of the hash. */
export const challengeForHash = (hex: string): string => b64u(Buffer.from(hex, 'hex'));
