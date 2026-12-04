/**
 * Sethu client interface — the only code that talks to Sethu. Endpoints and bodies follow the
 * Sethu Hackathon Team Guide (private; ask the team lead). Owner: P1. P2 runs the bootstrap.
 *
 * Rules (from the guide, all binding):
 * - Auth: `Authorization: Bearer <SETHU_API_KEY>` (sk_sethu_…). The key lives ONLY in the backend
 *   .env — never in an app, Git, logs or chat.
 * - Base URL comes from SETHU_API_BASE (see .env.example); it is not written in this repo.
 * - ~60 requests/min per team: queue and back off on RATE_LIMITED using Retry-After.
 * - Quotas are small (DIDs, issuers, schemas, credentials). NEVER create DIDs or issue credentials
 *   in loops or automated tests against the live sandbox — tests use MockSethuClient.
 * - Test data only: no real names, phones or medical data.
 * - Errors arrive as { error: { code, message, detail } }; map them with mapSethuError().
 */

export type SubjectType = 'Human' | 'Organization' | 'NonHuman';

/** POST /v1/dids */
export interface CreateDidRequest { subject_type: SubjectType; display_name?: string }
export interface DidRecord { did: string; subject_type: SubjectType; status: string }

/** POST /v1/schemas — `disclosable` non-empty → SD-JWT, empty → VC-JWT. Needs organiser approval. */
export interface SchemaDefinition {
  schema_id: string; // must start with 'sudophish-' (unique across the chain)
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
  claims: Record<string, unknown>; // strings, booleans, whole numbers ≤ 2^53−1, arrays of strings
  valid_until?: string; // ISO 8601
}
export interface IssuedCredential { credential_id: string; credential: string; format: 'SD-JWT' | 'VC-JWT' }

export type CredentialStatus = 'active' | 'suspended' | 'revoked' | 'expired';

/** POST /v1/presentations — the holder (patient, or doctor for live checks) discloses a subset. */
export interface CreatePresentationRequest {
  credential_id: string;
  holder_did: string;
  disclose: string[];
  nonce: string;
  audience: string; // verifier DID
}

/** Names of the checks POST /v1/verify returns. Shown to users via packages/ui CHECK_LABELS. */
export const SETHU_VERIFY_CHECKS = [
  'format', 'signature', 'issuer_did_active', 'issuer_approved', 'schema_match',
  'validity_period', 'revocation_status', 'suspension_status', 'holder_binding',
] as const;
export type SethuVerifyCheck = (typeof SETHU_VERIFY_CHECKS)[number];

export interface VerifyResult {
  valid: boolean;
  checks: Partial<Record<SethuVerifyCheck, boolean>>;
  disclosed: Record<string, unknown>;
  issuer_did: string;
  schema_id: string;
  credential_id?: string;
}

/** POST /v1/assets — one asset per medicine batch (T4). */
export interface CreateAssetRequest {
  asset_id: string; // 'sudophish-batch-<batchNo>'
  creator_did: string; // manufacturer
  owner_did: string; // manufacturer at creation
  metadata_hash: string; // '0x' + 64 hex
  media_hash?: string;
}
export interface AssetHistoryEvent { event: string; from_did?: string; to_did?: string; at: string; tx_hash?: string }

export interface SethuClient {
  readonly mode: 'live' | 'mock';

  // identity
  /** POST /v1/dids — quota-limited. Called only by the bootstrap and on first patient login. */
  createDid(req: CreateDidRequest): Promise<DidRecord>;
  /** GET /v1/resolve/{did} */
  resolveDid(did: string): Promise<Record<string, unknown>>;

  // schemas and issuers (bootstrap only)
  /** POST /v1/schemas */
  registerSchema(def: SchemaDefinition): Promise<{ schema_id: string; status: string }>;
  /** GET /v1/schemas/approved */
  listApprovedSchemas(): Promise<{ schema_id: string; status: string }[]>;
  /** POST /v1/issuers — Requested → Approved by an organiser. */
  requestIssuer(req: { did: string; schema_id: string }): Promise<{ status: string }>;

  // credentials
  /** POST /v1/credentials */
  issueCredential(req: IssueCredentialRequest): Promise<IssuedCredential>;
  /** GET /v1/credentials?role=issued|held */
  listCredentials(role: 'issued' | 'held', did: string): Promise<IssuedCredential[]>;
  /** GET /v1/credentials/{id}/status */
  getCredentialStatus(credentialId: string): Promise<{ status: CredentialStatus }>;
  /** POST /v1/credentials/{id}/revoke — permanent. Issuer only. */
  revokeCredential(credentialId: string): Promise<void>;
  /** POST /v1/credentials/{id}/suspend — reversible. Issuer only. */
  suspendCredential(credentialId: string): Promise<void>;
  /** POST /v1/credentials/{id}/reinstate */
  reinstateCredential(credentialId: string): Promise<void>;

  // presentations
  /** POST /v1/presentations */
  createPresentation(req: CreatePresentationRequest): Promise<{ presentation: string }>;
  /** POST /v1/verify (public) — the backend also compares nonce and audience with its own request. */
  verify(req: { credential: string; nonce: string; audience: string }): Promise<VerifyResult>;

  // assets (T4)
  /** POST /v1/assets */
  createAsset(req: CreateAssetRequest): Promise<{ asset_id: string }>;
  /** POST /v1/assets/{id}/transfer — expected_owner_did guards against double transfer. */
  transferAsset(assetId: string, req: { new_owner_did: string; expected_owner_did: string }): Promise<void>;
  /** GET /v1/assets/{id}/history */
  getAssetHistory(assetId: string): Promise<AssetHistoryEvent[]>;
  /** GET /v1/assets/{id}/proof-bundle — attached to regulator evidence. */
  getAssetProofBundle(assetId: string): Promise<Record<string, unknown>>;
}

/** Sethu error codes (Team Guide) → our API error codes (packages/shared/src/errors.ts). */
export const SETHU_ERROR_MAP: Record<string, string> = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  SCHEMA_NOT_APPROVED: 'SCHEMA_NOT_APPROVED',
  ISSUER_NOT_APPROVED: 'ISSUER_NOT_APPROVED',
  CHAIN_REJECTED: 'SETHU_REJECTED',
  RATE_LIMITED: 'RATE_LIMITED',
  CHAIN_UNAVAILABLE: 'SETHU_UNAVAILABLE',
  QUOTA_EXCEEDED: 'SETHU_QUOTA_EXCEEDED',
  KEY_PAUSED: 'SETHU_UNAVAILABLE',
};

export function mapSethuError(code: string | undefined): string {
  return (code && SETHU_ERROR_MAP[code]) || 'SETHU_REJECTED';
}

/**
 * Issuing a doctor order (T2), in order:
 * 1. verify the WebAuthn assertion (challenge = content_hash) against a passkey bound to doctorDid;
 * 2. getCredentialStatus(doctor's licence) must be 'active' (store it as licence_status_at_issue);
 * 3. issueCredential({ issuer_did: doctorDid, holder_did: patientDid, schema_id: 'sudophish-order-v1', claims })
 *    with claims.content_hash = the signed hash; write orders + doctor_authorisations rows.
 *
 * Dispatching a batch (T4): check the pharmacy licence status → transferAsset(asset, { new_owner_did:
 * pharmacyDid, expected_owner_did: current owner }) → issueCredential(batch credential to pharmacyDid).
 * Recall: revokeCredential() on every dispatch credential of the batch; hold: suspendCredential().
 */
