# 02 · Architecture

**Phone apps hold the patient's data, a thin backend holds only hashes and counters, and Setu holds
keys, schemas and revocation bits — the lecture's three-tier model.**

## 1. Layers

```mermaid
flowchart TB
  subgraph C["Clients · React + Vite PWAs"]
    DOC["Doctor app (M1)<br/>own DID + passkey, authorise Rx, Doctor Identity QR, hospital bills"]
    VAULT["Patient vault (M2)<br/>Tier 3 on phone: Rx, bills, receipts, recall alerts"]
    PHARM["Pharmacy app (M3)<br/>request QR, verify, pack scan, receipts"]
    PUB["Public verify (M3)<br/>scan pack / Doctor Identity / Prescription QR / claim check, no app"]
    REG["Regulator view (M5)<br/>practitioner + pharmacy licences, recalls, alerts, stock vs sales"]
  end
  subgraph B["MediTrust backend (M4) · Node.js + Express"]
    AUTH[Auth: OTP, staff login, WebAuthn]
    ISS[Issuance service]
    DAZ[Doctor authorisation<br/>passkey + DID proof over content hash]
    PRES[Presentation broker]
    VER[Verification service]
    REF[Refill counter]
    BILL[Bills and receipts]
    BATCH[Batch + Merkle service]
    RCL[Recall and clone watch]
    AUD[Audit log]
    SC[Setu client]
    IP[IPFS client + AES-GCM]
  end
  PG[(Postgres)]
  RD[(Redis)]
  subgraph S["Setu sandbox · Tier 1"]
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

1. **Only `services/backend` talks to Setu.** The Bearer token and API key never ship to a browser.
2. **No raw patient health data in Postgres.** Prescriptions are tracked by `sha256(rx_id)`;
   diagnoses, item lists and names live only inside credentials (vault) and encrypted IPFS files.
   One short-lived exception: a prescription draft is held AES-GCM encrypted for at most 10 minutes
   between the doctor's review and passkey authorisation, then deleted.
3. **Every app talks to the backend only through `contracts/openapi.yaml`.**
4. **QR codes carry small payloads** (request ids, pack proofs, a doctor DID, a prescription verify
   token), never full credentials, except the paper-fallback link.
5. **The doctor authorises, the hospital issues.** No prescription is issued unless the doctor's
   passkey (bound to the doctor's own DID) and the doctor's DID proof both sign its content hash, and
   the doctor's `PractitionerLicence` and `DoctorAffiliation` are both active (decision 008).

## 2. Storage tiers

| Tier | Where | Holds | Never holds |
| --- | --- | --- | --- |
| 1 | Setu ledger | DIDs, public keys, schemas, issuer approvals, credential hashes, revocation bits | Any PII |
| 2 | IPFS (Kubo locally / Pinata) | AES-256-GCM encrypted: prescription PDFs, bill PDFs, doctor photos, batch serial manifests | Plaintext anything |
| 3a | Patient vault (IndexedDB on phone) | Credentials (SD-JWT strings), decoded claims, receipts, profile, IPFS keys | — |
| 3b | Backend Postgres/Redis | Hashes, counters, request state, licence status cache, audit chain, scan events | Diagnoses, names, item lists |

## 3. Key sequences

### F1 · Prescribe (doctor authorises, hospital issues)

```mermaid
sequenceDiagram
  autonumber
  participant D as Doctor app
  participant B as Backend
  participant S as Setu
  participant I as IPFS
  participant V as Patient vault
  D->>B: POST /api/prescriptions/drafts {patientDid, patient, drug}
  B->>B: gate: doctor DID has active PractitionerLicence + active DoctorAffiliation (prescribing_rights = yes)
  B->>B: fix issued_at + random salt, content_hash = sha256(canonical content)
  B-->>D: {draftId, contentHash, summary, webauthnOptions(challenge = contentHash)}
  D->>D: doctor reviews summary, navigator.credentials.get() (fingerprint)
  D->>B: POST /api/prescriptions {draftId, passkeyAssertion}
  B->>B: verify assertion: challenge == contentHash, passkey bound to doctor DID, counter ok
  B->>S: POST /presentations/create {holder: doctor DID, PractitionerLicence, nonce: contentHash, audience: hospital DID}
  B->>S: POST /presentations/verify {same nonce + audience}
  S-->>B: Pass (signature, not revoked)
  B->>B: insert doctor_authorisations(assertion, did_proof, content_hash)
  B->>I: upload AES-GCM encrypted PDF
  I-->>B: CID
  B->>S: POST /credentials/issue {issuerDid: hospital, holderDid: patient, mt-rx-v1, claims + prescriber_did + content_hash + doctor_authz_id}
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
  participant S as Setu
  alt pharmacist scans the patient's Prescription QR
    P->>B: POST /api/presentation-requests {purpose: dispense, rxToken}
    B-->>V: request appears in vault inbox (GET /api/vault/requests)
  else patient scans the pharmacy's request QR
    P->>B: POST /api/presentation-requests {purpose: dispense}
    B-->>P: {requestId, nonce, audienceDid, qr}
    V->>V: scan QR, decode mt:req
  end
  V->>B: GET /api/presentation-requests/{id} (public info + verifier licence check)
  V->>V: consent screen (what will be shared)
  V->>B: POST /api/presentation-requests/{id}/respond {credentialId, disclose[]}
  B->>S: POST /presentations/create {credential, disclose, audience, nonce}
  B->>S: POST /presentations/verify {presentation, nonce, audience}
  S-->>B: Pass / Fail
  B->>B: MediTrust rules: refill left? schedule? expiry?
  B->>B: doctor authorisation: passkey + DID proof over this credential's content_hash
  B->>S: prescriber licence still active? (status / revocation log)
  P->>B: GET /api/presentation-requests/{id} (poll every 1 s)
  B-->>P: {status: verified, disclosed claims, checks[]}
  P->>B: POST /api/packs/verify (each pack)
  P->>B: POST /api/dispenses {requestId, quantity, packs[]}
  B->>B: decrement refill counter, audit entry, pack_sales
  alt quantity_left == 0
    B->>S: revoke prescription credential (bit 0 -> 1)
  end
  B->>S: POST /credentials/issue (MedicalBill receipt to patient)
  B-->>P: {remaining, receiptCredentialId}
```

### F5 · Recall

```mermaid
sequenceDiagram
  autonumber
  participant R as Regulator view
  participant B as Backend
  participant S as Setu
  participant V as Patient vault
  participant P as Pharmacy app
  R->>B: POST /api/recalls {batchNo, reason, severity}
  B->>S: revoke MedicineBatch credential (bit 0 -> 1)
  B->>B: recalls table + audit entry
  V->>B: GET /api/recalls?since=... (on open + every 60 s)
  V->>V: match batchNos in local receipts -> alert
  P->>B: POST /api/packs/verify (that batch)
  B-->>P: {result: recalled}
```

### F6 · Scan Before You Consult (permanent Doctor Identity QR)

```mermaid
sequenceDiagram
  autonumber
  participant W as verify-web (patient phone)
  participant B as Backend
  participant S as Setu
  participant D as Doctor app
  W->>W: scan permanent QR mt:doc {did} (/d/<payload>)
  W->>B: GET /api/doctors/{doctorDid}
  B->>S: licence + affiliation status (revocation bits, or our revocation log)
  B-->>W: licence (Demo regulator), affiliations, status, photo
  W->>W: amber "Licence valid — compare the photo" + button Confirm in person
  W->>B: POST /api/doctor-checks {doctorDid}
  B-->>W: {checkId, matchCode}
  D->>B: GET /api/doctor-checks (poll) -> pending check + matchCode
  D->>D: doctor sees match code, approves with passkey
  D->>B: POST /api/doctor-checks/{checkId}/respond {allow, passkeyAssertion}
  B->>S: presentations/create + verify (PractitionerLicence + DoctorAffiliation, audience = public verifier, nonce)
  W->>B: GET /api/doctor-checks/{checkId} (poll)
  B-->>W: {status: verified, doctor: licence + affiliations}
```

### F9 · Verify a prescription (Prescription Verification QR)

```mermaid
sequenceDiagram
  autonumber
  participant W as verify-web
  participant B as Backend
  participant S as Setu
  W->>W: scan mt:rx {t} (/r/<payload>)
  W->>B: GET /api/rx-verify/{token}
  B->>B: sha256(token) -> prescription row (no claims stored)
  B->>B: re-check stored doctor authorisation (passkey sig + DID proof nonce == content_hash)
  B->>S: revocation bit of the Prescription; prescriber licence status
  B-->>W: outcome, hospital, prescriber + licence status, authorisation ✓, dispensing status
```

## 4. Component responsibilities

| Component | Owner | Responsibilities |
| --- | --- | --- |
| Auth | M4 | Phone OTP (mocked in demo), staff login, WebAuthn registration/assertion, session tokens |
| Issuance service | M4 | Licence + affiliation gate, IPFS upload, Setu issue for Rx, practitioner and pharmacy licences, affiliations, stockists, batches, bills |
| Doctor authorisation | M4 | Drafts and content hash, passkey assertion bound to the doctor DID, DID proof (presentation with nonce = content hash), stored authorisation, re-check at dispense and on the Prescription QR |
| Doctor identity | M4 | Public profile behind the Doctor Identity QR, live checks with match code |
| Revocation service | M4 | Issuer-only revocation (docs/11), reason log, banned-formulation list, review queue, evidence-pack validation |
| Presentation broker | M4 | Create requests (nonce, audience), accept vault responses, call Setu create + verify |
| Verification service | M4 | Setu verify + MediTrust rules (refills, schedule, verifier licence, recall, doctor authorisation, prescriber licence) |
| Refill counter | M4 | Atomic decrement on `rx_id_hash`, revoke at zero |
| Batch + Merkle | M4 | Build Merkle tree of serials, manifest to IPFS, issue batch credential, pack proofs |
| Recall and clone watch | M4 | Revoke batches, recall feed, scan-count + distance anomaly flags |
| Audit log | M4 | Hash-chained events for dispenses, recalls, suspensions |
| Setu client | M4 | Typed wrapper for sandbox REST (see `docs/03`) |

## 5. Deployment (demo)

- `docker compose up` runs Postgres 16, Redis 7, IPFS Kubo.
- Backend on Render (or a laptop with a tunnel such as `cloudflared` for phone access over HTTPS —
  WebAuthn and camera APIs require HTTPS).
- Apps on Vercel or served by Vite with `--host` behind the same tunnel.
