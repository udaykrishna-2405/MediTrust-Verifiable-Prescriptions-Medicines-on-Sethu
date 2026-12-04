/**
 * MockSethuClient — behaves like the Sethu sandbox for development, tests and offline demos.
 * Real Ed25519 signatures, real SD-JWT selective disclosure with key binding (nonce + audience),
 * revocation and suspension, issuer approval, schema checks, and assets with history.
 * Differences from live: schemas and issuer requests are approved instantly (no organiser),
 * and there are no quotas. State is kept in the sethu_mock table so it survives restarts.
 */
import { generateKeyPairSync, createPrivateKey, createPublicKey, randomBytes, randomUUID, sign, verify as edVerify } from 'node:crypto';
import { q } from '../db';
import { ApiError } from '../util/http';
import { b64uJson, decodeCredential, digestOf, parseB64uJson } from './sdjwt';
import type {
  AssetHistoryEvent, AssetRecord, CreateAssetRequest, CreateDidRequest, CreatePresentationRequest, CredentialStatus,
  IssueCredentialRequest, IssuedCredential, SchemaDefinition, SethuClient, VerifyReport,
} from './client';

interface DidRec { did: string; subject_type: string; label?: string; role?: string; privateKeyPem: string; publicKeyPem: string; active: boolean }
interface CredRec { credential_id: string; issuer_did: string; holder_did: string; schema_id: string; format: string; credential: string; status: CredentialStatus; valid_until?: string }
interface AssetRec extends AssetRecord { history: AssetHistoryEvent[] }

const get = async <T>(k: string): Promise<T | undefined> => (await q<{ v: T }>('SELECT v FROM sethu_mock WHERE k = $1', [k]))[0]?.v;
const put = async (k: string, v: unknown): Promise<void> => {
  await q('INSERT INTO sethu_mock (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', [k, JSON.stringify(v)]);
};
const list = async <T>(prefix: string): Promise<T[]> => (await q<{ v: T }>('SELECT v FROM sethu_mock WHERE k LIKE $1', [`${prefix}%`])).map((r) => r.v);

const err = (status: number, sethuCode: string, msg: string): never => {
  const map: Record<string, string> = { NOT_FOUND: 'NOT_FOUND', ISSUER_NOT_APPROVED: 'ISSUER_NOT_APPROVED', SCHEMA_NOT_APPROVED: 'SCHEMA_NOT_APPROVED', VALIDATION_FAILED: 'SETHU_REJECTED', CHAIN_REJECTED: 'SETHU_REJECTED' };
  throw new ApiError(status, (map[sethuCode] ?? 'SETHU_REJECTED') as never, `Sethu: ${msg}`);
};

function signJwt(header: Record<string, unknown>, payload: Record<string, unknown>, privateKeyPem: string): string {
  const input = `${b64uJson(header)}.${b64uJson(payload)}`;
  const sig = sign(null, Buffer.from(input), createPrivateKey(privateKeyPem)).toString('base64url');
  return `${input}.${sig}`;
}
function checkJwt(jwt: string, publicKeyPem: string): boolean {
  const [h, p, s] = jwt.split('.');
  try { return edVerify(null, Buffer.from(`${h}.${p}`), createPublicKey(publicKeyPem), Buffer.from(s, 'base64url')); } catch { return false; }
}

/** Minimal JSON-schema check: required keys, primitive types, enums, no extra keys. */
function schemaErrors(schema: Record<string, unknown>, claims: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const props = (schema.properties ?? {}) as Record<string, { type?: string; enum?: unknown[]; items?: { type?: string } }>;
  for (const r of (schema.required ?? []) as string[]) if (claims[r] === undefined) errors.push(`missing ${r}`);
  for (const [k, v] of Object.entries(claims)) {
    const p = props[k];
    if (!p) { if (schema.additionalProperties === false) errors.push(`unknown claim ${k}`); continue; }
    const t = p.type;
    const ok = t === 'string' ? typeof v === 'string'
      : t === 'integer' ? Number.isInteger(v) && Math.abs(v as number) <= Number.MAX_SAFE_INTEGER
      : t === 'number' ? typeof v === 'number'
      : t === 'boolean' ? typeof v === 'boolean'
      : t === 'array' ? Array.isArray(v) : true;
    if (!ok) errors.push(`${k} must be ${t}`);
    if (p.enum && !p.enum.includes(v)) errors.push(`${k} not allowed`);
  }
  return errors;
}

export class MockSethuClient implements SethuClient {
  readonly mode = 'mock' as const;

  async health(): Promise<boolean> { return true; }

  async createDid(req: CreateDidRequest): Promise<{ did: string }> {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const did = `did:sethu:${randomBytes(16).toString('hex')}`;
    const rec: DidRec = {
      did, subject_type: req.subject_type, label: req.label, role: req.role, active: true,
      privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
    await put(`did:${did}`, rec);
    return { did };
  }

  private async did(did: string): Promise<DidRec> {
    return (await get<DidRec>(`did:${did}`)) ?? err(404, 'NOT_FOUND', `${did} is not a registered DID`);
  }

  async resolveDid(did: string): Promise<Record<string, unknown>> {
    const d = await this.did(did);
    return { id: d.did, verificationMethod: [{ id: `${d.did}#key-1`, type: 'Ed25519VerificationKey2020', publicKeyPem: d.publicKeyPem }], deactivated: !d.active };
  }

  async registerSchema(def: SchemaDefinition): Promise<{ schema_id: string; status: string }> {
    const existing = await get<SchemaDefinition & { status: string }>(`schema:${def.schema_id}`);
    if (existing) return { schema_id: def.schema_id, status: existing.status };
    for (const d of def.disclosable) if (!((def.json_schema.properties ?? {}) as Record<string, unknown>)[d]) err(400, 'VALIDATION_FAILED', `disclosable ${d} is not a top-level property`);
    await put(`schema:${def.schema_id}`, { ...def, status: 'active' }); // mock: approved at once
    return { schema_id: def.schema_id, status: 'active' };
  }

  async getSchemaStatus(schemaId: string): Promise<{ status: string }> {
    const s = await get<{ status: string }>(`schema:${schemaId}`);
    return s ? { status: s.status } : err(404, 'NOT_FOUND', `no schema ${schemaId}`);
  }

  async requestIssuer(req: { issuer_did: string; schema_id: string }): Promise<{ status: string }> {
    await this.did(req.issuer_did);
    await this.getSchemaStatus(req.schema_id);
    await put(`issuer:${req.issuer_did}|${req.schema_id}`, { status: 'Approved' }); // mock: approved at once
    return { status: 'Approved' };
  }

  async getIssuerStatus(issuerDid: string, schemaId: string): Promise<{ status: string }> {
    return (await get<{ status: string }>(`issuer:${issuerDid}|${schemaId}`)) ?? { status: 'None' };
  }

  async issueCredential(req: IssueCredentialRequest): Promise<IssuedCredential> {
    const schema = await get<SchemaDefinition & { status: string }>(`schema:${req.schema_id}`);
    if (!schema || schema.status !== 'active') err(409, 'SCHEMA_NOT_APPROVED', `schema ${req.schema_id} not active`);
    if ((await this.getIssuerStatus(req.issuer_did, req.schema_id)).status !== 'Approved') err(403, 'ISSUER_NOT_APPROVED', `${req.issuer_did} may not issue ${req.schema_id}`);
    const issuer = await this.did(req.issuer_did);
    await this.did(req.holder_did);
    const problems = schemaErrors(schema!.json_schema, req.claims);
    if (problems.length) err(400, 'VALIDATION_FAILED', problems.join('; '));

    const credential_id = `urn:uuid:${randomUUID()}`;
    const now = Math.floor(Date.now() / 1000);
    const payload: Record<string, unknown> = {
      iss: req.issuer_did, sub: req.holder_did, jti: credential_id, vct: req.schema_id, iat: now,
      cnf: { kid: req.holder_did }, status: { list: credential_id },
    };
    if (req.valid_until) payload.exp = Math.floor(new Date(req.valid_until).getTime() / 1000);
    const disclosable = new Set(schema!.disclosable);
    const disclosures: string[] = [];
    const sd: string[] = [];
    for (const [k, v] of Object.entries(req.claims)) {
      if (v === undefined) continue;
      if (disclosable.has(k)) {
        const d = b64uJson([randomBytes(16).toString('base64url'), k, v]);
        disclosures.push(d);
        sd.push(digestOf(d));
      } else payload[k] = v;
    }
    const isSd = disclosable.size > 0;
    if (isSd) { payload._sd = sd.sort(); payload._sd_alg = 'sha-256'; }
    const jwt = signJwt({ alg: 'EdDSA', typ: isSd ? 'vc+sd-jwt' : 'vc+jwt', kid: `${issuer.did}#key-1` }, payload, issuer.privateKeyPem);
    const credential = isSd ? `${jwt}~${disclosures.join('~')}~` : jwt;
    const rec: CredRec = { credential_id, issuer_did: req.issuer_did, holder_did: req.holder_did, schema_id: req.schema_id, format: isSd ? 'vc+sd-jwt' : 'vc+jwt', credential, status: 'active', valid_until: req.valid_until };
    await put(`cred:${credential_id}`, rec);
    return { credential_id, format: rec.format, credential };
  }

  private async cred(id: string): Promise<CredRec> {
    return (await get<CredRec>(`cred:${id}`)) ?? err(404, 'NOT_FOUND', `no credential ${id}`);
  }

  async listCredentials(role: 'issued' | 'held', did: string): Promise<IssuedCredential[]> {
    const all = await list<CredRec>('cred:');
    return all.filter((c) => (role === 'issued' ? c.issuer_did : c.holder_did) === did)
      .map((c) => ({ credential_id: c.credential_id, format: c.format, credential: c.credential }));
  }

  async getCredential(id: string): Promise<IssuedCredential> {
    const c = await this.cred(id);
    return { credential_id: c.credential_id, format: c.format, credential: c.credential };
  }

  async getCredentialStatus(id: string): Promise<{ status: CredentialStatus }> {
    const c = await this.cred(id);
    if (c.status === 'active' && c.valid_until && new Date(c.valid_until).getTime() < Date.now()) return { status: 'expired' };
    return { status: c.status };
  }

  private async setStatus(id: string, to: CredentialStatus, from?: CredentialStatus): Promise<void> {
    const c = await this.cred(id);
    if (c.status === 'revoked') err(422, 'CHAIN_REJECTED', 'credential already revoked');
    if (from && c.status !== from) err(422, 'CHAIN_REJECTED', `credential is ${c.status}`);
    c.status = to;
    await put(`cred:${id}`, c);
  }
  async revokeCredential(id: string): Promise<void> { await this.setStatus(id, 'revoked'); }
  async suspendCredential(id: string): Promise<void> { await this.setStatus(id, 'suspended', 'active'); }
  async reinstateCredential(id: string): Promise<void> { await this.setStatus(id, 'active', 'suspended'); }

  async createPresentation(req: CreatePresentationRequest): Promise<{ format: string; presentation: string }> {
    const c = await this.cred(req.credential_id);
    if (c.holder_did !== req.holder_did) err(403, 'VALIDATION_FAILED', 'holder does not hold this credential');
    const holder = await this.did(req.holder_did);
    const parts = c.credential.split('~').filter(Boolean);
    const jwt = parts[0];
    const keep = parts.slice(1).filter((d) => req.disclose.includes(String(parseB64uJson<unknown[]>(d)[1])));
    const sdPart = `${jwt}~${keep.map((d) => `${d}~`).join('')}`;
    const kb = signJwt({ alg: 'EdDSA', typ: 'kb+jwt' }, {
      nonce: req.nonce, aud: req.audience, iat: Math.floor(Date.now() / 1000),
      sd_hash: digestOf(sdPart),
    }, holder.privateKeyPem);
    return { format: c.format, presentation: `${sdPart}${kb}` };
  }

  async verify(req: { credential: string; nonce?: string; audience?: string }): Promise<VerifyReport> {
    const checks: VerifyReport['checks'] = [];
    const add = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, ...(detail ? { detail } : {}) });
    let dec;
    try { dec = decodeCredential(req.credential); } catch {
      add('format', false, 'not an SD-JWT or VC-JWT');
      return { valid: false, checks, claims: {} };
    }
    const sd = new Set((dec.payload._sd as string[] | undefined) ?? []);
    const formatOk = dec.disclosures.every((d) => sd.has(digestOf(d.raw)));
    add('format', formatOk, formatOk ? undefined : 'a disclosure does not match the signed digests');
    const issuer = dec.issuer ? await get<DidRec>(`did:${dec.issuer}`) : undefined;
    add('signature', !!issuer && checkJwt(dec.jwt, issuer.publicKeyPem));
    add('issuer_did_active', !!issuer?.active);
    const approved = dec.issuer && dec.schemaId ? (await this.getIssuerStatus(dec.issuer, dec.schemaId)).status === 'Approved' : false;
    add('issuer_approved', approved);
    const schema = dec.schemaId ? await get<SchemaDefinition & { status: string }>(`schema:${dec.schemaId}`) : undefined;
    add('schema_match', !!schema && schema.status === 'active');
    const now = Math.floor(Date.now() / 1000);
    add('validity_period', dec.payload.exp === undefined || (dec.payload.exp as number) > now);
    const rec = dec.credentialId ? await get<CredRec>(`cred:${dec.credentialId}`) : undefined;
    add('revocation_status', !!rec && rec.status !== 'revoked');
    add('suspension_status', !!rec && rec.status !== 'suspended');
    let bindingOk = true;
    let bindingDetail: string | undefined;
    if (req.nonce || req.audience || dec.kbJwt) {
      const holder = dec.holder ? await get<DidRec>(`did:${dec.holder}`) : undefined;
      if (!dec.kbJwt || !holder || !checkJwt(dec.kbJwt, holder.publicKeyPem)) { bindingOk = false; bindingDetail = 'no valid key binding from the holder'; }
      else {
        const kb = parseB64uJson(dec.kbJwt.split('.')[1]);
        const sdPart = req.credential.slice(0, req.credential.length - dec.kbJwt.length);
        if (kb.sd_hash !== digestOf(sdPart)) { bindingOk = false; bindingDetail = 'presentation was altered'; }
        else if (req.nonce !== undefined && kb.nonce !== req.nonce) { bindingOk = false; bindingDetail = 'nonce mismatch'; }
        else if (req.audience !== undefined && kb.aud !== req.audience) { bindingOk = false; bindingDetail = 'audience mismatch'; }
      }
    }
    add('holder_binding', bindingOk, bindingDetail);
    return {
      valid: checks.every((c) => c.ok), checks, claims: dec.claims,
      issuer_did: dec.issuer, holder_did: dec.holder, schema_id: dec.schemaId, credential_id: dec.credentialId,
    };
  }

  async createAsset(req: CreateAssetRequest): Promise<AssetRecord> {
    if (await get(`asset:${req.asset_id}`)) err(422, 'CHAIN_REJECTED', 'asset id already exists');
    if (!/^0x[0-9a-f]{64}$/.test(req.metadata_hash) || !/^0x[0-9a-f]{64}$/.test(req.media_hash)) err(400, 'VALIDATION_FAILED', 'hashes must be 0x + 64 hex');
    await this.did(req.creator_did);
    const owner = req.owner_did ?? req.creator_did;
    const rec: AssetRec = { asset_id: req.asset_id, creator_did: req.creator_did, owner_did: owner, metadata_hash: req.metadata_hash, media_hash: req.media_hash,
      history: [{ event: 'created', to_did: owner, at: new Date().toISOString(), tx: `0x${randomBytes(32).toString('hex')}` }] };
    await put(`asset:${req.asset_id}`, rec);
    const { history: _h, ...pub } = rec;
    return pub;
  }

  private async asset(id: string): Promise<AssetRec> {
    return (await get<AssetRec>(`asset:${id}`)) ?? err(404, 'NOT_FOUND', `no asset ${id}`);
  }
  async getAsset(id: string): Promise<AssetRecord> { const { history: _h, ...pub } = await this.asset(id); return pub; }

  async transferAsset(id: string, req: { new_owner_did: string; expected_owner_did?: string }): Promise<void> {
    const a = await this.asset(id);
    if (req.expected_owner_did && a.owner_did !== req.expected_owner_did) err(422, 'CHAIN_REJECTED', 'owner changed');
    await this.did(req.new_owner_did);
    a.history.push({ event: 'transferred', from_did: a.owner_did, to_did: req.new_owner_did, at: new Date().toISOString(), tx: `0x${randomBytes(32).toString('hex')}` });
    a.owner_did = req.new_owner_did;
    await put(`asset:${id}`, a);
  }

  async getAssetHistory(id: string): Promise<AssetHistoryEvent[]> { return (await this.asset(id)).history; }

  async getAssetProofBundle(id: string): Promise<Record<string, unknown>> {
    const a = await this.asset(id);
    return { asset: { ...a, history: undefined }, events: a.history, note: 'mock proof bundle' };
  }
}
