/**
 * LiveSethuClient — calls the real Sethu /v1 API (Team Guide §6). Server-side only.
 * - One serial queue spaced to SETHU_MAX_RPM (default 55/min, under the ~60/min team limit).
 * - 429 RATE_LIMITED: waits Retry-After seconds and retries (max 3 times), never in a tight loop.
 * - 502 CHAIN_UNAVAILABLE on a write: we do NOT blindly repeat it (it may have committed);
 *   the caller gets SETHU_UNAVAILABLE and should read before retrying.
 * - The key is sent only in the Authorization header and never logged.
 */
import { config } from '../config';
import { ApiError } from '../util/http';
import type {
  AssetHistoryEvent, AssetRecord, CreateAssetRequest, CreateDidRequest, CreatePresentationRequest, CredentialStatus,
  IssueCredentialRequest, IssuedCredential, SchemaDefinition, SethuClient, VerifyReport,
} from './client';
import { SETHU_ERROR_MAP, SETHU_VERIFY_CHECKS } from './client';
import { decodeCredential } from './sdjwt';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class LiveSethuClient implements SethuClient {
  readonly mode = 'live' as const;
  private readonly base: string;
  private readonly key: string;
  private readonly gapMs: number;
  private chain: Promise<unknown> = Promise.resolve();
  private last = 0;

  constructor(base = config.SETHU_API_BASE!, key = config.SETHU_API_KEY!, rpm = config.SETHU_MAX_RPM) {
    this.base = base.replace(/\/$/, '');
    this.key = key;
    this.gapMs = Math.ceil(60_000 / rpm);
  }

  /** Every call goes through this queue, one at a time, spaced to the rate limit. */
  private call<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, auth = true): Promise<T> {
    const run = async (): Promise<T> => {
      for (let attempt = 0; ; attempt++) {
        const wait = this.last + this.gapMs - Date.now();
        if (wait > 0) await sleep(wait);
        this.last = Date.now();
        let res: Response;
        try {
          res = await fetch(`${this.base}${path}`, {
            method,
            headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(auth ? { Authorization: `Bearer ${this.key}` } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(20_000),
          });
        } catch {
          throw new ApiError(503, 'SETHU_UNAVAILABLE', 'Sethu did not respond — try again in a moment');
        }
        const text = await res.text();
        const json = text ? safeJson(text) : undefined;
        if (res.ok) return json as T;
        const code = (json as { error?: { code?: string; message?: string } } | undefined)?.error?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'CHAIN_REJECTED');
        if (code === 'RATE_LIMITED' && attempt < 3) {
          const after = Number(res.headers.get('Retry-After') ?? '5');
          await sleep(Math.min(Math.max(after, 1), 60) * 1000);
          continue;
        }
        const mapped = SETHU_ERROR_MAP[code] ?? { code: 'SETHU_REJECTED', status: 502 };
        const message = (json as { error?: { message?: string } } | undefined)?.error?.message ?? `Sethu answered ${res.status}`;
        throw new ApiError(mapped.status, mapped.code as never, `Sethu: ${message}`);
      }
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }

  async health(): Promise<boolean> {
    try { await this.call('GET', '/health', undefined, false); return true; } catch { return false; }
  }
  createDid(req: CreateDidRequest) { return this.call<{ did: string }>('POST', '/v1/dids', req); }
  resolveDid(did: string) { return this.call<Record<string, unknown>>('GET', `/v1/resolve/${encodeURIComponent(did)}`, undefined, false); }
  registerSchema(def: SchemaDefinition) { return this.call<{ schema_id: string; status: string }>('POST', '/v1/schemas', def); }
  getSchemaStatus(id: string) { return this.call<{ status: string }>('GET', `/v1/schemas/${encodeURIComponent(id)}`); }
  requestIssuer(req: { issuer_did: string; schema_id: string }) { return this.call<{ status: string }>('POST', '/v1/issuers', req); }
  getIssuerStatus(did: string, schemaId: string) {
    return this.call<{ status: string }>('GET', `/v1/issuers/${encodeURIComponent(did)}/schemas/${encodeURIComponent(schemaId)}`);
  }

  /** Longest validity Sethu accepted in this run (days); learnt from "valid_until is too far ahead". */
  private maxValidDays: number | null = null;
  async issueCredential(req: IssueCredentialRequest): Promise<IssuedCredential> {
    const capped = (days: number) => {
      const max = new Date(Date.now() + days * 86_400_000);
      return req.valid_until && new Date(req.valid_until) > max ? { ...req, valid_until: max.toISOString() } : req;
    };
    if (this.maxValidDays) return this.call<IssuedCredential>('POST', '/v1/credentials', capped(this.maxValidDays));
    try {
      return await this.call<IssuedCredential>('POST', '/v1/credentials', req);
    } catch (e) {
      if (!req.valid_until || !/too far ahead/i.test((e as Error).message)) throw e;
    }
    // Sethu caps how far ahead a credential may run. Keep the real date in our database; shorten it on Sethu.
    for (const days of [365, 180, 90, 30, 7]) {
      try {
        const r = await this.call<IssuedCredential>('POST', '/v1/credentials', capped(days));
        this.maxValidDays = days;
        console.warn(`Sethu: credentials capped at ${days} days of validity (Sethu's limit).`);
        return r;
      } catch (e) {
        if (!/too far ahead/i.test((e as Error).message)) throw e;
      }
    }
    throw new Error('Sethu: valid_until is too far ahead even at 7 days');
  }
  async listCredentials(role: 'issued' | 'held', did: string): Promise<IssuedCredential[]> {
    const r = await this.call<unknown>('GET', `/v1/credentials?role=${role}&did=${encodeURIComponent(did)}`);
    const arr = Array.isArray(r) ? r : ((r as { credentials?: unknown[] })?.credentials ?? []);
    return arr as IssuedCredential[];
  }
  getCredential(id: string) { return this.call<IssuedCredential>('GET', `/v1/credentials/${encodeURIComponent(id)}`); }

  async getCredentialStatus(id: string): Promise<{ status: CredentialStatus }> {
    const r = await this.call<Record<string, unknown>>('GET', `/v1/credentials/${encodeURIComponent(id)}/status`);
    return { status: normaliseStatus(r) };
  }
  async revokeCredential(id: string) { await this.call('POST', `/v1/credentials/${encodeURIComponent(id)}/revoke`); }
  async suspendCredential(id: string) { await this.call('POST', `/v1/credentials/${encodeURIComponent(id)}/suspend`); }
  async reinstateCredential(id: string) { await this.call('POST', `/v1/credentials/${encodeURIComponent(id)}/reinstate`); }

  createPresentation(req: CreatePresentationRequest) { return this.call<{ format: string; presentation: string }>('POST', '/v1/presentations', req); }

  async verify(req: { credential: string; nonce?: string; audience?: string }): Promise<VerifyReport> {
    const r = await this.call<Record<string, unknown>>('POST', '/v1/verify', req, false);
    const checks = normaliseChecks(r.checks);
    let claims = (r.claims ?? r.disclosed ?? r.revealed ?? r.revealed_claims) as Record<string, unknown> | undefined;
    let dec: ReturnType<typeof decodeCredential> | undefined;
    try { dec = decodeCredential(req.credential); } catch { /* the report still tells us it failed */ }
    if (!claims && dec) claims = dec.claims;
    return {
      valid: r.valid === true && checks.every((c) => c.ok),
      checks,
      claims: claims ?? {},
      issuer_did: (r.issuer_did as string) ?? dec?.issuer,
      holder_did: (r.holder_did as string) ?? dec?.holder,
      schema_id: (r.schema_id as string) ?? dec?.schemaId,
      credential_id: (r.credential_id as string) ?? dec?.credentialId,
    };
  }

  createAsset(req: CreateAssetRequest) { return this.call<AssetRecord>('POST', '/v1/assets', req); }
  getAsset(id: string) { return this.call<AssetRecord>('GET', `/v1/assets/${encodeURIComponent(id)}`); }
  async transferAsset(id: string, req: { new_owner_did: string; expected_owner_did?: string }) {
    await this.call('POST', `/v1/assets/${encodeURIComponent(id)}/transfer`, req);
  }
  async getAssetHistory(id: string): Promise<AssetHistoryEvent[]> {
    return parseAssetHistory(await this.call<unknown>('GET', `/v1/assets/${encodeURIComponent(id)}/history`));
  }
  /** Raw replies, for the diagnostic route only. */
  raw(path: string) { return this.call<unknown>('GET', path); }
  getAssetProofBundle(id: string) { return this.call<Record<string, unknown>>('GET', `/v1/assets/${encodeURIComponent(id)}/proof-bundle`); }
}

function safeJson(t: string): unknown { try { return JSON.parse(t); } catch { return undefined; } }

/** The status endpoint reports revoked / suspended; accept the shapes it may use. */
function normaliseStatus(r: Record<string, unknown>): CredentialStatus {
  const s = String(r.status ?? '').toLowerCase();
  if (s.includes('revok') || r.revoked === true) return 'revoked';
  if (s.includes('suspend') || r.suspended === true) return 'suspended';
  if (s.includes('expir') || r.expired === true) return 'expired';
  return 'active';
}

/** Checks arrive in the guide's order; accept an array of {name, passed|ok|valid} or a name → bool map. */
function normaliseChecks(c: unknown): VerifyReport['checks'] {
  if (Array.isArray(c)) {
    return c.map((x: Record<string, unknown>) => ({
      name: String(x.name ?? x.check ?? 'check'),
      ok: Boolean(x.ok ?? x.passed ?? x.valid ?? x.result === 'pass'),
      ...(x.detail || x.message ? { detail: String(x.detail ?? x.message) } : {}),
    }));
  }
  if (c && typeof c === 'object') {
    return SETHU_VERIFY_CHECKS.filter((n) => n in (c as object)).map((n) => {
      const v = (c as Record<string, unknown>)[n];
      return { name: n, ok: typeof v === 'object' && v ? Boolean((v as Record<string, unknown>).ok ?? (v as Record<string, unknown>).passed ?? (v as Record<string, unknown>).valid) : Boolean(v) };
    });
  }
  return [];
}

/** Sethu asset history, in whatever envelope it arrives (live: event.body.event_type + payload). */
export function parseAssetHistory(r: unknown): AssetHistoryEvent[] {
  const o = (r ?? {}) as Record<string, unknown>;
  const arr = (Array.isArray(r) ? r : ([o.events, o.history, o.items, o.data, o.records, o.transfers].find(Array.isArray) ?? [])) as Record<string, unknown>[];
  const ms = (v: unknown) => (typeof v === 'number' ? new Date(v > 1e12 ? v : v * 1000).toISOString() : typeof v === 'string' ? v : undefined);
  return arr.map((raw) => {
    // Live Sethu: { event: { body: { event_type, created_at, issuer_id, payload: { AssetCreated | AssetTransferred: {...} } } }, event_hash, status }
    const body = ((raw.event as Record<string, unknown> | undefined)?.body ?? raw) as Record<string, unknown>;
    const payloads = (body.payload ?? {}) as Record<string, Record<string, unknown>>;
    const inner = (Object.values(payloads).find((x) => x && typeof x === 'object') ?? body) as Record<string, unknown>;
    const type = String(body.event_type ?? raw.event_type ?? body.event ?? raw.type ?? body.action ?? Object.keys(payloads)[0] ?? 'event').toLowerCase();
    const kind = type.includes('transfer') ? 'transferred' : type.includes('creat') ? 'created' : type;
    return {
      event: kind,
      from_did: (inner.from_owner_id ?? inner.previous_owner_id ?? inner.from_id ?? inner.from_did ?? inner.from ?? body.issuer_id) as string | undefined,
      to_did: (inner.new_owner_id ?? inner.to_owner_id ?? inner.to_id ?? inner.initial_owner_id ?? inner.creator_id ?? inner.to_did ?? inner.owner_did) as string | undefined,
      at: ms(body.created_at ?? raw.at ?? raw.timestamp ?? raw.created_at) ?? new Date().toISOString(),
      tx: (raw.event_hash ?? raw.tx_hash ?? raw.tx) as string | undefined,
    } as AssetHistoryEvent;
  });
  }
