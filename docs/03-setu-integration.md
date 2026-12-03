# 03 · Setu integration

**MediTrust uses Setu exactly as the lecture describes it — zero PII on-chain, three storage
tiers, revocation bits, the sandbox REST flow — and stays inside the team quota.**

Two sources back this file:
- **Lecture notes** (Setu = Sovereign Empowerment and Trust Harbor Utility): principles, storage
  model, REST endpoints.
- **What we saw in the Sethu Console** (team Sudo Phish): roles, quotas, schema builder, SD-JWT,
  presentation and verify screens.

Anything neither source confirms is marked **⚠ confirm** and tracked in [open-questions](open-questions.md).

## 1. Lecture principles → MediTrust

| Setu principle | MediTrust application |
| --- | --- |
| Zero PII on-chain | Ledger holds only DIDs, keys, schemas, hashes, revocation bits |
| Three-tier storage | Tier 1 Setu · Tier 2 IPFS (encrypted PDFs, photos, serial lists; CID in claims) · Tier 3 vault + app DB |
| Decoupled verification | Pharmacy / insurer verify on Setu; never call the hospital |
| Revocation bits (0 → 1), set only by the issuer | Government revokes pharmacy and practitioner licences · hospital revokes prescriptions and doctor affiliations · manufacturer revokes batches and stockist authorisations (see [docs/11](11-revocation.md)) |
| Selective disclosure (salts, sub-tree hashes) | Diagnosis hidden from pharmacies; items hidden from employers |
| Predicates ("age ≥ 18") | Issuer adds ready-made fields (`age_band`, `is_paediatric`); ⚠ confirm predicate support |
| DIDs for physical assets | Each medicine batch gets a digital-twin DID |
| Real-world anchors | Patient DID after phone OTP; staff via institutional email; each doctor's own DID anchored by a regulator-issued `PractitionerLicence` |
| Agent DIDs + scoped delegation | Stretch: refill agent / caregiver with `CareDelegation` |
| DPDP right to be forgotten | Delete Tier 2 + Tier 3; Tier 1 hash cannot be reversed |
| BFT consortium (7 validator nodes in sandbox) | Security argument: compromise needs > N/3 validators |

## 2. Facts from the console (sandbox beta)

| Fact | Consequence for us |
| --- | --- |
| DID roles: Issuer, Holder, Verifier; types: Organization, Human (lecture also lists `agent`) | Pick role and type per DID as in §4 |
| DID method `did:sethu:<32 hex>` (lecture writes `did:setu:`) | Never hard-code the prefix; read it from responses |
| Issue form accepts holder `did:sethu` **or `did:key`** | Self-custody vault (v2) is possible |
| A DID may issue a schema only after **issuer approval for that schema** (operator, or auto) | Approval = live licence to issue |
| Schemas need operator approval; rejected → register under a new ID; revoked schema stops new issuance but issued credentials stay valid | Get all 8 schemas approved on day one |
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
below are what the lecture lists; M4 adjusts `services/backend/src/setu` if the live API differs.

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

### Setu client interface (M4 implements, everyone else ignores)

```ts
// services/backend/src/setu/client.ts — interface only; implementation by M4
export interface SetuClient {
  login(): Promise<void>;                                   // POST /auth/login, caches Bearer + API key
  createDid(type: 'human' | 'organization' | 'agent', alias: string): Promise<{ did: string }>;
  postSchema(schema: SetuSchemaDefinition): Promise<{ schemaId: string; status: string }>;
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

`SETU_MOCK=true` in `.env` makes the backend use an in-memory mock with the same interface, so
nobody is blocked by sandbox downtime or quota.

## 4. DID budget (14 of 20 active, 5 of 5 issuers)

Adding T7 costs **no new DID**: doctors already had their own DIDs, and the practitioner licence is
issued by the existing `Health_Regulator_TN` issuer DID. Each new doctor costs one DID.

| Alias | Type | Role | Approved to issue | Created by |
| --- | --- | --- | --- | --- |
| Health_Regulator_TN | organization | Issuer (demo: **seeded mock regulator**) | `mt-pharmacy-licence-v1`, `mt-practitioner-licence-v1` | bootstrap |
| City_Hospital | organization | Issuer | `mt-rx-v1`, `mt-bill-v1`, `mt-doctor-affiliation-v1` | bootstrap |
| Sunrise_Hospital | organization | Issuer | `mt-rx-v1`, `mt-bill-v1`, `mt-doctor-affiliation-v1` | bootstrap |
| PharmaCo | organization | Issuer | `mt-batch-v1`, `mt-stockist-v1` | bootstrap |
| Pharmacy_X | organization | Issuer | `mt-bill-v1` (receipts) | bootstrap |
| Pharmacy_X_Counter | organization | Verifier | — (audience for dispense requests) | bootstrap |
| Pharmacy_X_Stock | organization | Holder | — (holds Pharmacy X's licence and stockist credentials) | bootstrap |
| Insurer_Demo | organization | Verifier | — (audience for claims) | bootstrap |
| Dr_A, Dr_B | human | Holder | — (each doctor's own DID: holds `PractitionerLicence` + `DoctorAffiliation`; signs DID proofs for prescriptions) | bootstrap |
| Patient_Asha, Patient_Ravi | human | Holder | — | F0 onboarding |
| Batch_SR13, Batch_PX22 | organization | Holder | — (digital twins holding their own batch credential) | batch creation |

Rules:
- **Never create DIDs in loops or tests against the real sandbox.** Created DIDs count toward the
  lifetime limit of 50 even after deactivation. Use `SETU_MOCK=true` for development.
- One DID per doctor, never shared and never reused when a doctor leaves (their licence and
  history stay tied to it).
- The public verifier identity for doctor checks and pack pages is the string
  `meditrust:public-verifier` (an identifier, not a DID) — verifying needs no DID.

## 5. Schemas (8 of 10)

Full JSON Schemas in [`schemas/`](../schemas). Summary:

| Schema ID | Credential type | Format | Disclosable |
| --- | --- | --- | --- |
| `mt-practitioner-licence-v1` | `PractitionerLicence` | SD-JWT | `registration_date`, `qualification`, `specialty`, `photo_cid` |
| `mt-doctor-affiliation-v1` | `DoctorAffiliation` | SD-JWT | `department`, `designation` |
| `mt-pharmacy-licence-v1` | `PharmacyLicence` | SD-JWT | `address` |
| `mt-stockist-v1` | `AuthorisedStockist` | VC-JWT | none |
| `mt-rx-v1` | `Prescription` | SD-JWT | all except `rx_id`, `hospital_name`, `schedule`, `prescriber_did`, `issued_at`, `content_hash`, `doctor_authz_id` |
| `mt-batch-v1` | `MedicineBatch` | VC-JWT | none |
| `mt-bill-v1` | `MedicalBill` | SD-JWT | `items`, `batch_nos`, `patient_name`, `diagnosis_code`, `gst_amount`, `pdf_cid` |
| `mt-delegation-v1` (stretch) | `CareDelegation` | VC-JWT | none |

Claim types: only Text and enum are confirmed in the console. Numbers, dates and lists are
therefore encoded as **strings** (see `schemas/README.md`) until ⚠ confirm.

Validity ("valid until"): practitioner licences their renewal date, H1 prescriptions 7 days, other prescriptions 30 days, licences their end
date, batches their expiry date, bills blank.

## 6. Key custody

| Version | Holder keys | Presentation | Status |
| --- | --- | --- | --- |
| v1 (demo) | Held by the Setu platform for `did:sethu` holders | Backend calls `/presentations/create` on the patient's behalf after the patient approves in the vault | Build this |
| v2 (stretch) | `did:key` generated in the vault, non-extractable Web Crypto key | Vault builds SD-JWT + KB-JWT locally; backend only calls `/presentations/verify` | Only if v1 is done and Setu accepts it |

We state the v1 limitation openly in the pitch: the sandbox operator holds holder keys.

### Doctor keys (decision 008)

| Key | Where | Signs | Protection |
| --- | --- | --- | --- |
| Doctor passkey | Doctor's phone secure hardware (WebAuthn, user verification required) | The prescription's `content_hash` (WebAuthn challenge) and live-check nonces | Non-exportable; bound to the doctor's DID in `webauthn_credentials.bound_did`; signature counter checked |
| Doctor DID key (v1) | Setu platform | The DID proof: PractitionerLicence presentation with nonce = `content_hash` | Backend calls `/presentations/create` for the doctor **only** right after a valid passkey assertion over the same hash |
| Doctor DID key (v2) | Doctor's own wallet, or the passkey public key added to the DID document | Same | ⚠ needs Setu to allow `did:key` doctors or DID-document updates (open question 11) |

So in v1 the passkey is the doctor's protected signing key and the DID proof ties that approval
to the doctor's ledger identity. Both are stored and re-checkable by anyone.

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
  Issued --> Cancelled: doctor cancels (revocation bit = 1)
  PartlyDispensed --> Cancelled
```

## 8. Bootstrap order (M5, day one)

1. Request the API key (operator approval takes time).
2. Create the 5 issuer DIDs + verifier/holder DIDs in §4 (console or `scripts/setu-bootstrap`).
3. Register the 8 schemas from `schemas/`.
4. Request issuer approval for every (issuer, schema) pair in §4.
5. Issue seed credentials, in this order: `PractitionerLicence` (regulator → Dr_A, Dr_B, labelled
   DEMO-SEED), then `DoctorAffiliation` (City_Hospital → Dr_A, Sunrise_Hospital → Dr_B, each after
   verifying the licence), `PharmacyLicence` (regulator → Pharmacy_X_Stock), `AuthorisedStockist`
   (PharmaCo → Pharmacy_X_Stock).
6. Record every DID, schema id and credential id in `.env.shared` (not committed) and in the team channel.
