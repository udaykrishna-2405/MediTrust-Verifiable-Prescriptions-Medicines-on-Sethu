# 02 · Architecture

**Phone apps hold the patient's data, a thin backend holds only hashes and counters, and Sethu holds
DIDs, schemas, issuer approvals and revocation bits — the lecture's three-tier model. Four trust
triangles share that one ledger.**

## 1. Trust triangles on Sethu

![Four MediTrust trust triangles around the Sethu ledger](assets/trust-triangles.svg)

| # | Issuer | Holder | Verifier | Credential | Who revokes |
| --- | --- | --- | --- | --- | --- |
| T1 | Government (demo regulator) | Doctor (own DID) | Hospital, pharmacy, patient | `PractitionerLicence` | Government |
| T2 | Government (demo regulator) | Pharmacy | Patient vault | `PharmacyLicence` | Government |
| T3 | Hospital (doctor approves with passkey) | Patient | Pharmacy | `Prescription` | Hospital |
| T4 | Manufacturer | Batch DID | Patient, public, pharmacy | `MedicineBatch` | Manufacturer |

- **Off Sethu:** credentials travel issuer → holder → verifier. The credential itself (names, drugs)
  never goes on the ledger.
- **Writes to Sethu:** each issuer registers its DID and schema and flips the revocation bit when it
  revokes. The government also approves which DIDs may issue which schema.
- **Reads from Sethu:** each verifier checks the signature, issuer approval, revocation bit, nonce
  and audience directly on Sethu, without calling the issuer.

## 2. Layers

```mermaid
flowchart TB
  subgraph C["Clients · React + Vite PWAs"]
    DOC["Doctor app (M1)<br/>own DID + passkey, approve Rx, Doctor Identity QR, prescriber list (admin)"]
    VAULT["Patient vault (M2)<br/>Tier 3 on phone: Rx, dispense records, recall alerts"]
    PHARM["Pharmacy app (M3)<br/>scan Rx QR, verify, pack scan, dispense"]
    PUB["Public verify (M3)<br/>Doctor Identity / Prescription / pack QR, no app"]
    REG["Regulator + manufacturer view (M5)<br/>doctor + pharmacy licences, batches, recalls, alerts"]
  end
  subgraph B["MediTrust backend (M4) · Node.js + Express"]
    AUTH[Auth: OTP, staff login, WebAuthn]
    LIC[Licences T1 + T2]
    RX[Prescriptions T3<br/>draft, passkey approval, issue]
    PRES[Presentation broker]
    VER[Verification service]
    REF[Refill counter]
    BATCH[Batches T4 + Merkle]
    RCL[Recall and clone watch]
    AUD[Audit log]
    SC[Sethu client]
    IP[IPFS client + AES-GCM]
  end
  PG[(Postgres)]
  RD[(Redis)]
  subgraph S["Sethu sandbox · Tier 1"]
    SD[DIDs + keys]
    SS[Schemas + issuer approvals]
    SR[Revocation bits]
    SAPI[/presentations/create + verify/]
  end
  IPFS[(IPFS · Tier 2)]
  C -->|HTTPS JSON, session token| B
  B --> PG
  B --> RD
  SC -->|Bearer JWT + API key| S
  IP --> IPFS
```

Rules that keep the architecture honest:

1. **Only `services/backend` talks to Sethu.** The Bearer token and API key never ship to a browser.
2. **No raw patient health data in Postgres.** Prescriptions are tracked by `sha256(rx_id)`;
   diagnoses and names live only inside credentials (vault) and encrypted IPFS files. One
   short-lived exception: a prescription draft is held AES-GCM encrypted for at most 10 minutes
   between the doctor's review and passkey approval, then deleted.
3. **Every app talks to the backend only through `contracts/openapi.yaml`.**
4. **QR codes carry small payloads** (request ids, pack proofs, a doctor DID, a prescription verify
   token), never full credentials, except the paper-fallback link.
5. **Whoever can vouch for a fact issues it** (decision 009). The government licenses doctors and
   pharmacies, the hospital issues prescriptions, the manufacturer issues batches. Only the issuer
   revokes.
6. **The doctor approves, the hospital issues.** No prescription is issued unless the doctor's
   passkey (bound to the doctor's own DID) signed its content hash, the doctor's licence is active,
   and the doctor is on the hospital's prescriber list (decision 008).

## 3. Storage tiers

| Tier | Where | Holds | Never holds |
| --- | --- | --- | --- |
| 1 | Sethu ledger | DIDs, public keys, schemas, issuer approvals, credential hashes, revocation bits | Any PII |
| 2 | IPFS (Kubo locally / Pinata) | AES-256-GCM encrypted: prescription PDFs, doctor photos, batch serial manifests | Plaintext anything |
| 3a | Patient vault (IndexedDB on phone) | Prescriptions (SD-JWT strings), decoded claims, dispense records, profile, IPFS keys | — |
| 3b | Backend Postgres/Redis | Hashes, counters, request state, licence status cache, prescriber lists, audit chain, scan events | Diagnoses, names, item lists |

## 4. Key sequences

### F1 · Prescribe (doctor approves, hospital issues)

```mermaid
sequenceDiagram
  autonumber
  participant D as Doctor app
  participant B as Backend
  participant S as Sethu
  participant I as IPFS
  participant V as Patient vault
  D->>B: POST /api/prescriptions/drafts {patientDid, patient, drug}
  B->>B: gate: doctor's T1 licence active + doctor on hospital prescriber list
  B->>B: fix issued_at + random salt, content_hash = sha256(canonical content)
  B-->>D: {draftId, contentHash, summary, webauthnOptions(challenge = contentHash)}
  D->>D: doctor reviews summary, navigator.credentials.get() (fingerprint)
  D->>B: POST /api/prescriptions {draftId, passkeyAssertion}
  B->>B: verify assertion: challenge == contentHash, passkey bound to doctor DID, counter ok
  B->>B: insert doctor_authorisations(assertion, content_hash)
  B->>I: upload AES-GCM encrypted PDF
  I-->>B: CID
  B->>S: POST /credentials/issue {issuerDid: City_Hospital, holderDid: patient, mt-rx-v1, claims + prescriber_did + content_hash + doctor_authz_id}
  S-->>B: credential (SD-JWT) + credential id
  B->>B: insert prescriptions(rx_id_hash, verify_token_hash, quantity_left, ...), delete draft
  B-->>D: 201 {rxId, credentialId, rxQr, verifyUrl}
  V->>B: GET /api/vault/credentials (poll or on open)
  B-->>V: new credential + pdf key + Prescription QR token
```

### F2 · Dispense (presentation broker pattern)

```mermaid
sequenceDiagram
  autonumber
  participant P as Pharmacy app
  participant B as Backend
  participant V as Patient vault
  participant S as Sethu
  alt pharmacist scans the patient's Prescription QR
    P->>B: POST /api/presentation-requests {purpose: dispense, rxToken}
    B-->>V: request appears in vault inbox (GET /api/vault/requests)
  else patient scans the pharmacy's request QR
    P->>B: POST /api/presentation-requests {purpose: dispense}
    B-->>P: {requestId, nonce, audienceDid, qr}
    V->>V: scan QR, decode mt:req
  end
  V->>B: GET /api/presentation-requests/{id} (verifier + its T2 licence status)
  V->>V: consent screen (what will be shared; diagnosis hidden)
  V->>B: POST /api/presentation-requests/{id}/respond {credentialId, disclose[]}
  B->>S: POST /presentations/create {credential, disclose, audience, nonce}
  B->>S: POST /presentations/verify {presentation, nonce, audience}
  S-->>B: Pass / Fail
  B->>B: MediTrust rules: refill left? schedule? expiry? doctor passkey over content_hash?
  B->>S: prescriber's T1 licence still active? (status / revocation log)
  P->>B: GET /api/presentation-requests/{id} (poll every 1 s)
  B-->>P: {status: verified, disclosed claims, checks[]}
  P->>B: POST /api/packs/verify (each pack, T4)
  P->>B: POST /api/dispenses {requestId, quantity, lineItems}
  B->>B: decrement refill counter, pack_sales, audit entry
  alt quantity_left == 0
    B->>S: revoke prescription credential (bit 0 -> 1)
  end
  B->>B: dispense record (pharmacy, batch nos, time, hash) -> vault outbox
  B-->>P: {quantityLeft, rxRevoked, batchNos}
```

### F4 · Recall

```mermaid
sequenceDiagram
  autonumber
  participant M as Manufacturer view
  participant B as Backend
  participant S as Sethu
  participant V as Patient vault
  participant P as Pharmacy app
  M->>B: POST /api/recalls {batchNo, reasonCode, reasonText, severity}
  B->>S: revoke MedicineBatch credential (bit 0 -> 1)
  B->>B: recalls + revocation log + audit entry
  V->>B: GET /api/recalls?since=... (on open + every 60 s)
  V->>V: match batch nos in local dispense records -> alert
  P->>B: POST /api/packs/verify (that batch)
  B-->>P: {result: recalled}
```

### F5 · Scan Before You Consult (Doctor Identity QR)

```mermaid
sequenceDiagram
  autonumber
  participant W as verify-web (patient phone)
  participant B as Backend
  participant S as Sethu
  participant D as Doctor app
  W->>W: scan permanent QR mt:doc {did} (/d/<payload>)
  W->>B: GET /api/doctors/{doctorDid}
  B->>S: T1 licence revocation status (or our revocation log)
  B-->>W: licence (Demo regulator), status, photo
  W->>W: amber "Licence valid — compare the photo" + Confirm in person
  W->>B: POST /api/doctor-checks {doctorDid}
  B-->>W: {checkId, matchCode}
  D->>B: GET /api/doctor-checks (poll) -> pending check + matchCode
  D->>D: doctor sees match code, approves with passkey
  D->>B: POST /api/doctor-checks/{checkId}/respond {allow, passkeyAssertion}
  B->>S: presentations/create + verify (PractitionerLicence, audience = public verifier, nonce)
  W->>B: GET /api/doctor-checks/{checkId} (poll)
  B-->>W: {status: verified, doctor}
```

### F6 · Verify a prescription (Prescription QR)

```mermaid
sequenceDiagram
  autonumber
  participant W as verify-web
  participant B as Backend
  participant S as Sethu
  W->>W: scan mt:rx {t} (/r/<payload>)
  W->>B: GET /api/rx-verify/{token}
  B->>B: sha256(token) -> prescription row (no claims stored)
  B->>B: re-check stored passkey signature over content_hash
  B->>S: revocation bit of the Prescription; prescriber's T1 licence status
  B-->>W: outcome, hospital, prescriber + licence status, passkey ✓, dispensing status
```

## 5. Component responsibilities

| Component | Owner | Responsibilities |
| --- | --- | --- |
| Auth | M4 | Phone OTP (mocked in demo), staff login, WebAuthn registration bound to the doctor DID, session tokens |
| Licences (T1, T2) | M4 | Regulator issues and revokes doctor and pharmacy licences; status cache; alerts hospitals when a listed doctor is suspended |
| Prescriber list | M4 | Hospital adds a doctor DID only with an active T1 licence; removal stops new prescriptions |
| Prescriptions (T3) | M4 | Drafts and content hash, passkey approval, IPFS upload, Sethu issue, Prescription QR tokens, public `rx-verify` |
| Presentation broker | M4 | Create requests (nonce, audience), vault inbox routing, call Sethu create + verify |
| Verification service | M4 | Sethu verify + MediTrust rules (refills, schedule, pharmacy licence, doctor passkey, prescriber licence) |
| Refill counter | M4 | Atomic decrement on `rx_id_hash`, revoke at zero |
| Batches (T4) + Merkle | M4 | Merkle tree of serials, manifest to IPFS, batch DID + credential, pack proofs |
| Recall and clone watch | M4 | Manufacturer revokes its batches, recall feed, scan-count + distance clone flags |
| Revocation log | M4 | Issuer-only revocation (docs/11), reason codes and text off-chain |
| Doctor identity | M4 | Public profile behind the Doctor Identity QR, live checks with match code |
| Audit log | M4 | Hash-chained events for dispenses, revocations, licence and prescriber changes |
| Sethu client | M4 | Typed wrapper for sandbox REST (see `docs/03`) |

## 6. Deployment (demo)

- `docker compose up` runs Postgres 16, Redis 7, IPFS Kubo.
- Backend on Render (or a laptop with a tunnel such as `cloudflared` for phone access over HTTPS —
  WebAuthn and camera APIs require HTTPS).
- Apps on Vercel or served by Vite with `--host` behind the same tunnel.
