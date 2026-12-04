/**
 * Sethu client interface (docs/03 §3). M4 implements `LiveSetuClient` and `MockSetuClient`.
 * Endpoint shapes come from the lecture notes; ⚠ confirm request/response bodies with organisers.
 */

export type DidType = 'human' | 'organization' | 'agent';

export interface SethuSchemaDefinition {
  schemaId: string;
  name: string;
  version: string;
  credentialType: string;
  authorDid: string;
  jsonSchema: Record<string, unknown>;
  disclosable: string[];
}

export interface IssueCredentialRequest {
  issuerDid: string;
  holderDid: string;
  schemaId: string;
  claims: Record<string, string>;
  /** YYYY-MM-DD; Sethu treats it as end of that day UTC. */
  validUntil?: string;
}

export interface CreatePresentationRequest {
  holderDid: string;
  credentialId: string;
  disclose: string[];
  audience: string;
  nonce: string;
}

export interface VerifyPresentationResult {
  pass: boolean;
  checks: { signature: boolean; schema: boolean; nonce: boolean; audience: boolean; notRevoked: boolean };
  disclosed: Record<string, string>;
  issuerDid: string;
  schemaId: string;
  credentialId?: string;
}

export interface SethuClient {
  readonly mode: 'live' | 'mock';
  /** POST /auth/login — caches Bearer JWT and API key. */
  login(): Promise<void>;
  /** POST /dids/create — NEVER call in loops or tests against live (quota). */
  createDid(type: DidType, alias: string): Promise<{ did: string }>;
  /** POST /schemas/post */
  postSchema(schema: SethuSchemaDefinition): Promise<{ schemaId: string; status: string }>;
  /** POST /credentials/issue */
  issueCredential(req: IssueCredentialRequest): Promise<{ credentialId: string; credential: string }>;
  /** POST /presentations/create */
  createPresentation(req: CreatePresentationRequest): Promise<{ presentation: string }>;
  /** POST /presentations/verify — checks signature, schema, nonce, revocation bit. */
  verifyPresentation(req: {
    presentation: string;
    expectedNonce?: string;
    expectedAudience?: string;
  }): Promise<VerifyPresentationResult>;
  /** Flip the credential's revocation bit 0 → 1. ⚠ confirm endpoint (open question 1). */
  revokeCredential(credentialId: string): Promise<void>;
  /**
   * Read a credential's revocation bit without a presentation, for the public Doctor Identity
   * page. ⚠ Not known to exist (open question 10). If absent, implementations return
   * `undefined` and the backend falls back to its own revocation log (statusSource = 'revocation_log').
   */
  getCredentialStatus?(credentialId: string): Promise<{ revoked: boolean } | undefined>;
}

/**
 * Doctor approval for one prescription (decisions 008, 009), v1:
 * 1. backend verifies the WebAuthn assertion (challenge = content_hash) against the passkey
 *    bound to the doctor's DID, and checks the doctor's PractitionerLicence is not revoked and the
 *    doctor is on the hospital's prescriber list;
 * 2. issueCredential({ issuerDid: hospitalDid, holderDid: patientDid, schemaId: 'mt-rx-v1', claims })
 *    with claims.content_hash = contentHash and claims.prescriber_did = doctorDid.
 * Stretch v2: between 1 and 2, createPresentation({ holderDid: doctorDid, credentialId:
 * practitionerLicenceId, disclose: [], audience: hospitalDid, nonce: contentHash }) as a DID proof.
 */
