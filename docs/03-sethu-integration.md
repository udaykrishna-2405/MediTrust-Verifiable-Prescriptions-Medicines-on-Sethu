# 03 · Sethu integration

> Sethu here means the **private CyStar / IIT Madras beta** shared only with winter-school
> participants, not the public "Setu" API platform. Use only the documented sandbox endpoints and
> the Sethu Console; never probe or brute-force the system.

**MediTrust uses Sethu exactly as the lecture describes it — zero PII on-chain, three storage
tiers, revocation bits, the sandbox REST flow — and stays inside the team quota.**

Two sources back this file:
- **Lecture notes** (Sethu = Sovereign Empowerment and Trust Harbor Utility): principles, storage
  model, REST endpoints.
- **What we saw in the Sethu Console** (team Sudo Phish): roles, quotas, schema builder, SD-JWT,
  presentation and verify screens.

Anything neither source confirms is marked **⚠ confirm** and tracked in [open-questions](open-questions.md).

## 1. Lecture principles → MediTrust

| Sethu principle | MediTrust application |
| --- | --- |
| Zero PII on-chain | Ledger holds only DIDs, keys, schemas, hashes, revocation bits |
| Three-tier storage | Tier 1 Sethu · Tier 2 IPFS (encrypted PDFs, photos, serial lists; CID in claims) · Tier 3 vault + app DB |
| Decoupled verification | Pharmacy, patient and public verify on Sethu; never call the hospital, regulator or manufacturer |
| Revocation bits (0 → 1), set only by the issuer | Government revokes doctor and pharmacy licences · hospital revokes prescriptions · manufacturer revokes batches (see [docs/11](11-revocation.md)) |
| Selective disclosure (salts, sub-tree hashes) | Diagnosis hidden from pharmacies; registration date hidden on the doctor check |
| Predicates ("age ≥ 18") | Issuer adds ready-made fields (`age_band`, `is_paediatric`); ⚠ confirm predicate support |
| DIDs for physical assets | Each medicine batch gets a digital-twin DID |
| Real-world anchors | Patient DID after phone OTP; staff via institutional email; each doctor's own DID anchored by a government `PractitionerLicence` |
| Issuer approval per (DID, schema) | The government's root-of-trust role: it approves who may issue which credential (decision 009) |
| DPDP right to be forgotten | Delete Tier 2 + Tier 3; Tier 1 hash cannot be reversed |
| BFT consortium (7 validator nodes in sandbox) | Security argument: compromise needs > N/3 validators |

## 2. Facts from the console (sandbox beta)

| Fact | Consequence for us |
| --- | --- |
| DID roles: Issuer, Holder, Verifier; types: Organization, Human (lecture also lists `agent`) | Pick role and type per DID as in §4 |
| DID method `did:sethu:<32 hex>` (lecture writes `did:sethu:`) | Never hard-code the prefix; read it from responses |
| Issue form accepts holder `did:sethu` **or `did:key`** | Self-custody vault (v2) is possible |
| A DID may issue a schema only after **issuer approval for that schema** (operator, or auto) | Approval = live licence to issue |
| Schemas need operator approval; rejected → register under a new ID; revoked schema stops new issuance but issued credentials stay valid | Get all 4 schemas approved on day one |
| Any selectively disclosable field → format **SD-JWT**, otherwise **VC-JWT** | `mt-batch-v1` is VC-JWT; others SD-JWT |
| No claim may be named `id` (holder DID becomes subject id); `additionalProperties: false` | Schemas in `schemas/` follow this |
| "Valid until" = end of a day, UTC, or blank | Expiry has day granularity |
| Present: choose claims, audience (verifier DID or identifier), nonce | Matches our presentation broker |
| Verify accepts VC-JWT, SD-JWT (with or without key binding), VP-JWT; verifying needs no DID; optional expected nonce/audience | Public pages can verify without a DID |
| API keys work only after operator approval | Request the key **first** |
| Lifetime quotas: 50 DIDs created, 20 active, 5 issuer DIDs, 10 schemas, 500 credentials | Budget in §4 |
| Other teams' approved schemas are visible to all | We could accept another team's credential; avoid their domains |

## 3. REST flow (endpoints from the lecture)

Base URL, exact request and response bodies: **⚠ confirm** against the sandbox docs. The shapes
below are what the lecture lists; M4 adjusts `services/backend/src/sethu` if the live API differs.

| Step | Endpoint | Input (lecture) | Output | Used by |
| --- | --- | --- | --- | --- |
| 1 | `POST /teams/register` | team details | `team_id` | Done once (team Sudo Phish) |
| 2 | `POST /auth/login` | team credentials | Bearer JWT + API key | Backend startup |
| 3 | `POST /dids/create` | `{"type": "human" \| "organization" \| "agent", "alias": "City_Hospital"}` | DID | Bootstrap, patient onboarding |
| 3b | `/dids/approve` | admin only | — | Consortium admin approves DIDs/issuers |
| 4 | `POST /schemas/post` | JSON Schema + disclosable fields | schema id | Bootstrap |
| 5 | Issuer request (console Issuers page) | issuer DID + schema | approval status | Bootstrap |
| 6 | `POST /credentials/issue` | `issuerDid`, `holderDid`, `schemaId`, claims, valid-until | credential (SD-JWT / VC-JWT) + id | Issuance service |
| 7 | `POST /presentations/create` (also called ask/prove) | credential, fields to disclose, audience DID, nonce | presentation | Presentation broker |
| 8 | `POST /presentations/verify` | presentation, expected nonce, expected audience | Pass/Fail (signature, schema, nonce, revocation bit) | Verification service |
| 9 | Revocation (bit 0 → 1) | credential id | — | **⚠ confirm endpoint** — lecture describes it, lists no path |

### Sethu client interface (M4 implements, everyone else ignores)

```ts
// services/backend/src/sethu/client.ts — interface only; implementation by M4
export interface SethuClient {
  login(): Promise<void>;                                   // POST /auth/login, caches Bearer + API key
  createDid(type: 'human' | 'organization' | 'agent', alias: string): Promise<{ did: string }>;
  postSchema(schema: SethuSchemaDefinition): Promise<{ schemaId: string; status: string }>;
  issueCredential(req: {
    issuerDid: string; holderDid: string; schemaId: string;
    claims: Record<string, unknown>; validUntil?: string;   // YYYY-MM-DD
  }): Promise<{ credentialId: string; credential: string }>;
  createPresentation(req: {
    holderDid: string; credentialId: string; disclose: string[];
    audience: string; nonce: string;
  }): Promise<{ presentation: string }>;
  verifyPresentation(req: {
    presentation: string; expectedNonce?: string; expectedAudience?: string;
  }): Promise<{ pass: boolean; checks: Record<string, boolean>; disclosed: Record<string, unknown>;
               issuerDid: string; schemaId: string; credentialId?: string }>;
  revokeCredential(credentialId: string): Promise<void>;    // ⚠ confirm
  getCredentialStatus?(credentialId: string): Promise<{ revoked: boolean } | undefined>; // ⚠ may not exist
}
```

`SETHU_MOCK=true` in `.env` makes the backend use an in-memory mock with the same interface, so
nobody is blocked by sandbox downtime or quota.

## 4. DID budget (10 of 20 active, 3 of 5 issuers)

| Alias | Type | Role | Approved to issue | Created by |
| --- | --- | --- | --- | --- |
| Health_Regulator_TN | organization | Issuer (demo: **seeded mock regulator**) | `mt-practitioner-licence-v1`, `mt-pharmacy-licence-v1` | bootstrap |
| City_Hospital | organization | Issuer | `mt-rx-v1` | bootstrap |
| PharmaCo | organization | Issuer | `mt-batch-v1` | bootstrap |
| Pharmacy_X | organization | Holder + verifier | — (holds its `PharmacyLicence`; audience for dispense requests) | bootstrap |
| Dr_A, Dr_B | human | Holder | — (each doctor's own DID; holds a `PractitionerLicence`; presents it in live checks) | bootstrap |
| Patient_Asha, Patient_Ravi | human | Holder | — | F0 onboarding |
| Batch_SR13, Batch_PX22 | organization | Holder | — (digital twins holding their own batch credential) | batch creation |

Rules:
- **Never create DIDs in loops or tests against the real sandbox.** Created DIDs count toward the
  lifetime limit of 50 even after deactivation. Use `SETHU_MOCK=true` for development.
- One DID per doctor, never shared and never reused when a doctor leaves (their licence and
  history stay tied to it).
- The public verifier identity for doctor checks and pack pages is the string
  `meditrust:public-verifier` (an identifier, not a DID) — verifying needs no DID.
- Two issuer slots stay free (for a second hospital or manufacturer if time allows).

## 5. Schemas (4 of 10)

Full JSON Schemas in [`schemas/`](../schemas). Summary:

| Triangle | Schema ID | Credential type | Format | Disclosable |
| --- | --- | --- | --- | --- |
| T1 | `mt-practitioner-licence-v1` | `PractitionerLicence` | SD-JWT | `registration_date`, `qualification`, `specialty`, `photo_cid` |
| T2 | `mt-pharmacy-licence-v1` | `PharmacyLicence` | SD-JWT | `address` |
| T3 | `mt-rx-v1` | `Prescription` | SD-JWT | all except `rx_id`, `hospital_name`, `schedule`, `prescriber_did`, `issued_at`, `content_hash`, `doctor_authz_id` |
| T4 | `mt-batch-v1` | `MedicineBatch` | VC-JWT | none |

Claim types: only Text and enum are confirmed in the console. Numbers, dates and lists are
therefore encoded as **strings** (see `schemas/README.md`) until ⚠ confirm.

Validity ("valid until"): licences their renewal or end date, H1 prescriptions 7 days, other
prescriptions 30 days, batches their expiry date.

## 6. Key custody

| Version | Holder keys | Presentation | Status |
| --- | --- | --- | --- |
| v1 (demo) | Held by the Sethu platform for `did:sethu` holders | Backend calls `/presentations/create` on the patient's behalf after the patient approves in the vault | Build this |
| v2 (stretch) | `did:key` generated in the vault, non-extractable Web Crypto key | Vault builds SD-JWT + KB-JWT locally; backend only calls `/presentations/verify` | Only if v1 is done and Sethu accepts it |

We state the v1 limitation openly in the pitch: the sandbox operator holds holder keys.

### Doctor keys (decisions 008, 009)

| Key | Where | Signs | Protection |
| --- | --- | --- | --- |
| Doctor passkey (v1) | Doctor's phone secure hardware (WebAuthn, user verification required) | The prescription's `content_hash` (WebAuthn challenge) and live-check nonces | Non-exportable; bound to the doctor's DID in `webauthn_credentials.bound_did`; signature counter checked |
| Doctor DID key (v1) | Sethu platform | Licence presentations in live checks only | Backend presents only after a valid passkey assertion |
| DID proof per prescription (stretch v2) | Sethu platform, later the doctor's own wallet | Licence presentation with nonce = `content_hash`, audience = hospital DID | ⚠ v2; needs Sethu to allow `did:key` doctors or DID-document updates (open question 11) |

In v1 the passkey is the doctor's protected signing key. Its signature over the content hash is
stored and anyone can re-check it.

## 7. Prescription lifecycle

```mermaid
stateDiagram-v2
  [*] --> Issued
  Issued --> PartlyDispensed: dispense (quantity_left > 0)
  PartlyDispensed --> PartlyDispensed: dispense
  Issued --> UsedUp: dispense (quantity_left = 0)
  PartlyDispensed --> UsedUp: dispense (quantity_left = 0)
  UsedUp --> [*]: revocation bit = 1
  Issued --> Expired: valid-until passes
  PartlyDispensed --> Expired
  Issued --> Cancelled: hospital cancels (revocation bit = 1)
  PartlyDispensed --> Cancelled
```

## 8. Bootstrap order (M5, day one)

1. Request the API key (operator approval takes time).
2. Create the 3 issuer DIDs and the holder DIDs in §4 (console or `scripts/sethu-bootstrap.md`).
3. Register the 4 schemas from `schemas/`.
4. Request issuer approval for every (issuer, schema) pair in §4.
5. Issue seed credentials: `PractitionerLicence` (regulator → Dr_A, Dr_B, `DEMO-SEED`) and
   `PharmacyLicence` (regulator → Pharmacy_X). Add Dr_A and Dr_B to City Hospital's prescriber list.
6. Record every DID, schema id and credential id in `.env.shared` (not committed) and in the team channel.
