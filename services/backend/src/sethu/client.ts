/**
 * Sethu client interface — the only code that talks to Sethu. Endpoints and bodies follow the
 * Sethu Hackathon Team Guide (private; ask the team lead for it, never commit its URLs or keys).
 *
 * Binding rules from the guide:
 * - `Authorization: Bearer <SETHU_API_KEY>` on every /v1 call except the public ones. Backend only.
 * - ~60 requests/min per team: LiveSethuClient queues and honours Retry-After on 429.
 * - Lifetime quotas (DIDs, issuer DIDs, schemas, credentials): never create DIDs or issue in loops
 *   or tests against the live sandbox — tests use MockSethuClient.
 * - A 502 CHAIN_UNAVAILABLE write may still have committed: read before repeating it.
 * - Test data only. Only top-level claims may be disclosable. Whole numbers ≤ 2^53 − 1.
 */

export type SubjectType = 'Human' | 'Organization' | 'NonHuman';
export type DidRole = 'issuer' | 'holder' | 'verifier';
export type CredentialStatus = 'active' | 'suspended' | 'revoked' | 'expired';

/** POST /v1/dids */
export interface CreateDidRequest { subject_type: SubjectType; label?: string; role?: DidRole }

/** POST /v1/schemas — non-empty `disclosable` → SD-JWT; empty → VC-JWT. Needs organiser approval. */
export interface SchemaDefinition {
  schema_id: string;
  name: string;
  version: string;
  credential_type: string;
  author_did: string;
  json_schema: Record<string, unknown>;
  disclosable: string[];
}

/** POST /v1/credentials */
export interface IssueCredentialRequest {
  issuer_did: string;
  schema_id: string;
  holder_did: string;
  claims: Record<string, unknown>;
  valid_until?: string; // RFC 3339
}
export interface IssuedCredential { credential_id: string; format: string; credential: string; schema_id?: string; issuer_did?: string; status?: string; issued_at?: string; valid_until?: string }

/** POST /v1/presentations */
export interface CreatePresentationRequest {
  credential_id: string;
  holder_did: string;
  disclose: string[];
  nonce: string;
  audience: string;
}

/** Check names POST /v1/verify reports, in this order. */
export const SETHU_VERIFY_CHECKS = [
  'format', 'signature', 'issuer_did_active', 'issuer_approved', 'schema_match',
  'validity_period', 'revocation_status', 'suspension_status', 'holder_binding',
] as const;

export interface VerifyReport {
  valid: boolean;
  checks: { name: string; ok: boolean; detail?: string }[];
  /** Claims revealed by the presentation (always-shown + disclosed). */
  claims: Record<string, unknown>;
  issuer_did?: string;
  holder_did?: string;
  schema_id?: string;
  credential_id?: string;
}

/** POST /v1/assets — hashes are 0x + 64 lowercase hex (SHA-256 of metadata JSON and media). */
export interface CreateAssetRequest {
  asset_id: string;
  creator_did: string;
  owner_did?: string;
  metadata_hash: string;
  media_hash: string;
  metadata_uri?: string;
  media_uri?: string;
}
export interface AssetRecord { asset_id: string; owner_did: string; creator_did: string; metadata_hash: string; media_hash: string }
export interface AssetHistoryEvent { event: string; from_did?: string; to_did?: string; at: string; tx?: string }

export interface SethuClient {
  readonly mode: 'live' | 'mock';
  /** GET /health (public) */
  health(): Promise<boolean>;

  /** POST /v1/dids — quota-limited. Bootstrap, seed and patient sign-up only. */
  createDid(req: CreateDidRequest): Promise<{ did: string }>;
  /** GET /v1/resolve/{did} (public) */
  resolveDid(did: string): Promise<Record<string, unknown>>;

  /** POST /v1/schemas */
  registerSchema(def: SchemaDefinition): Promise<{ schema_id: string; status: string }>;
  /** GET /v1/schemas/{schema_id} — pending | active | rejected | revoked */
  getSchemaStatus(schemaId: string): Promise<{ status: string }>;
  /** POST /v1/issuers — Requested → Approved */
  requestIssuer(req: { issuer_did: string; schema_id: string }): Promise<{ status: string }>;
  /** GET /v1/issuers/{issuer_did}/schemas/{schema_id} */
  getIssuerStatus(issuerDid: string, schemaId: string): Promise<{ status: string }>;

  /** POST /v1/credentials */
  issueCredential(req: IssueCredentialRequest): Promise<IssuedCredential>;
  /** GET /v1/credentials?role=issued|held&did= */
  listCredentials(role: 'issued' | 'held', did: string): Promise<IssuedCredential[]>;
  /** GET /v1/credentials/{id} */
  getCredential(credentialId: string): Promise<IssuedCredential>;
  /** GET /v1/credentials/{id}/status */
  getCredentialStatus(credentialId: string): Promise<{ status: CredentialStatus }>;
  /** POST /v1/credentials/{id}/revoke — permanent */
  revokeCredential(credentialId: string): Promise<void>;
  /** POST /v1/credentials/{id}/suspend — reversible */
  suspendCredential(credentialId: string): Promise<void>;
  /** POST /v1/credentials/{id}/reinstate */
  reinstateCredential(credentialId: string): Promise<void>;

  /** POST /v1/presentations */
  createPresentation(req: CreatePresentationRequest): Promise<{ format: string; presentation: string }>;
  /** POST /v1/verify (public) */
  verify(req: { credential: string; nonce?: string; audience?: string }): Promise<VerifyReport>;

  /** POST /v1/assets */
  createAsset(req: CreateAssetRequest): Promise<AssetRecord>;
  /** GET /v1/assets/{id} */
  getAsset(assetId: string): Promise<AssetRecord>;
  /** POST /v1/assets/{id}/transfer */
  transferAsset(assetId: string, req: { new_owner_did: string; expected_owner_did?: string }): Promise<void>;
  /** GET /v1/assets/{id}/history */
  getAssetHistory(assetId: string): Promise<AssetHistoryEvent[]>;
  /** GET /v1/assets/{id}/proof-bundle */
  getAssetProofBundle(assetId: string): Promise<Record<string, unknown>>;
}

/** Sethu error codes (Team Guide §7) → our API error codes and HTTP status. */
export const SETHU_ERROR_MAP: Record<string, { code: string; status: number }> = {
  UNAUTHORIZED: { code: 'SETHU_UNAVAILABLE', status: 502 },
  VALIDATION_FAILED: { code: 'SETHU_REJECTED', status: 502 },
  NOT_FOUND: { code: 'NOT_FOUND', status: 404 },
  SCHEMA_NOT_APPROVED: { code: 'SCHEMA_NOT_APPROVED', status: 409 },
  ISSUER_NOT_APPROVED: { code: 'ISSUER_NOT_APPROVED', status: 409 },
  CHAIN_REJECTED: { code: 'SETHU_REJECTED', status: 502 },
  RATE_LIMITED: { code: 'RATE_LIMITED', status: 429 },
  CHAIN_UNAVAILABLE: { code: 'SETHU_UNAVAILABLE', status: 503 },
  QUOTA_EXCEEDED: { code: 'SETHU_QUOTA_EXCEEDED', status: 503 },
  KEY_PAUSED: { code: 'SETHU_UNAVAILABLE', status: 503 },
};
