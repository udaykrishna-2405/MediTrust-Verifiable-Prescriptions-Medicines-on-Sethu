/**
 * Sign-in (decision 011): email + password, one step, every role.
 * Sessions are random bearer tokens; only their sha256 is stored.
 */
import { Router, type NextFunction, type Request, type Response } from 'express';
import { LoginSchema, RegisterPatientSchema, UpdateOrganisationSchema, type AuthResult, type User } from '@meditrust/shared';
import { one, q } from '../db';
import { audit } from '../audit';
import { sethu } from '../sethu';
import { ah, fail, parse } from '../util/http';
import { checkPassword, decrypt, emailHash, encrypt, hashPassword, randomToken, sha256Hex } from '../util/crypto';
import { issueHealthId } from '../modules/healthid';

export type Role = 'patient' | 'doctor' | 'lab' | 'pharmacist' | 'regulator' | 'manufacturer';
export interface Account {
  id: string; role: Role; did: string; display_name: string | null; display_name_enc: Buffer | null;
  org_name: string | null;
}

declare module 'express-serve-static-core' {
  interface Request { account?: Account }
}

export const displayName = (a: Account): string =>
  a.display_name ?? (a.display_name_enc ? decrypt(a.display_name_enc).toString('utf8') : 'User');

export async function toUser(a: Account): Promise<User> {
  return { id: a.id, role: a.role, displayName: displayName(a), did: a.did, ...(a.org_name ? { orgName: a.org_name } : {}) };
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

// ---------- sessions ----------

async function newSession(a: Account): Promise<string> {
  const token = randomToken();
  await q('INSERT INTO sessions (token_hash, account_id) VALUES ($1, $2)', [sha256Hex(token), a.id]);
  await audit('sign_in', { account: a.id, role: a.role });
  return token;
}

async function signedIn(a: Account): Promise<AuthResult> {
  return { user: await toUser(a), token: await newSession(a) };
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
  res.status(201).json(await signedIn(a));
}));

authRouter.post('/api/auth/login', ah(async (req, res) => {
  const b = parse(LoginSchema, req.body);
  throttle(`login:${req.ip}:${emailHash(b.email)}`);
  const a = await one<Account & { password_hash: string }>('SELECT * FROM accounts WHERE email_hash = $1', [emailHash(b.email)]);
  const ok = a ? checkPassword(b.password, a.password_hash) : (checkPassword(b.password, 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false);
  if (!a || !ok) fail(401, 'LOGIN_FAILED');
  res.json(await signedIn(a!));
}));

authRouter.get('/api/auth/me', requireAuth(), ah(async (req, res) => { res.json(await toUser(req.account!)); }));

/** A doctor's hospital or clinic. Printed on their prescriptions; organisations keep their licensed name. */
authRouter.put('/api/auth/me/organisation', requireAuth('doctor'), ah(async (req, res) => {
  const b = parse(UpdateOrganisationSchema, req.body);
  const a = (await one<Account>('UPDATE accounts SET org_name = $2 WHERE id = $1 RETURNING *', [req.account!.id, b.orgName.trim()]))!;
  res.json(await toUser(a));
}));

authRouter.post('/api/auth/logout', requireAuth(), ah(async (req, res) => {
  await q('DELETE FROM sessions WHERE token_hash = $1', [sha256Hex(req.headers.authorization!.slice(7).trim())]);
  res.status(204).end();
}));
