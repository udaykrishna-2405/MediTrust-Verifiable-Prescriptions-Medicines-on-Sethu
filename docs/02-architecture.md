# 02 · Architecture

**Phone apps hold the patient's data, a thin backend holds only hashes and counters, and Setu holds
keys, schemas and revocation bits — the lecture's three-tier model.**

## 1. Layers

```mermaid
flowchart TB
  subgraph C["Clients · React + Vite PWAs"]
    DOC["Doctor app (M1)<br/>passkey signing, licence QR, hospital bills"]
    VAULT["Patient vault (M2)<br/>Tier 3 on phone: Rx, bills, receipts, recall alerts"]
    PHARM["Pharmacy app (M3)<br/>request QR, verify, pack scan, receipts"]
    PUB["Public verify (M3)<br/>scan pack / doctor / claim check, no app"]
    REG["Regulator view (M5)<br/>licences, recalls, alerts, stock vs sales"]
  end
  subgraph B["MediTrust backend (M4) · Node.js + Express"]
    AUTH[Auth: OTP, staff login, WebAuthn]
    ISS[Issuance service]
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
3. **Every app talks to the backend only through `contracts/openapi.yaml`.**
4. **QR codes carry small payloads** (request ids, pack proofs), never full credentials, except the
   paper-fallback link.

## 2. Storage tiers

| Tier | Where | Holds | Never holds |
| --- | --- | --- | --- |
| 1 | Setu ledger | DIDs, public keys, schemas, issuer approvals, credential hashes, revocation bits | Any PII |
| 2 | IPFS (Kubo locally / Pinata) | AES-256-GCM encrypted: prescription PDFs, bill PDFs, doctor photos, batch serial manifests | Plaintext anything |
| 3a | Patient vault (IndexedDB on phone) | Credentials (SD-JWT strings), decoded claims, receipts, profile, IPFS keys | — |
| 3b | Backend Postgres/Redis | Hashes, counters, request state, licence status cache, audit chain, scan events | Diagnoses, names, item lists |

## 3. Key sequences

### F1 · Prescribe

```mermaid
sequenceDiagram
  autonumber
  participant D as Doctor app
  participant B as Backend
  participant S as Setu
  participant I as IPFS
  participant V as Patient vault
  D->>B: POST /api/webauthn/authenticate/options
  D->>D: navigator.credentials.get() (fingerprint)
  D->>B: POST /api/prescriptions {patientDid, items, passkeyAssertion}
  B->>B: verify passkey, check doctor licence status (cache + Setu verify)
  B->>I: upload AES-GCM encrypted PDF
  I-->>B: CID
  B->>S: POST /credentials/issue {issuerDid: hospital, holderDid: patient, schemaId: mt-rx-v1, claims}
  S-->>B: credential (SD-JWT) + credential id
  B->>B: insert prescriptions(rx_id_hash, quantity_left, ...)
  B-->>D: 201 {rxId, credentialId}
  V->>B: GET /api/vault/credentials (poll or on open)
  B-->>V: new credential + pdf key
```

### F2 · Dispense (presentation broker pattern)

```mermaid
sequenceDiagram
  autonumber
  participant P as Pharmacy app
  participant B as Backend
  participant V as Patient vault
  participant S as Setu
  P->>B: POST /api/presentation-requests {purpose: dispense}
  B-->>P: {requestId, nonce, audienceDid, qr}
  P->>P: show request QR
  V->>V: scan QR, decode mt:req
  V->>B: GET /api/presentation-requests/{id} (public info + verifier licence check)
  V->>V: consent screen (what will be shared)
  V->>B: POST /api/presentation-requests/{id}/respond {credentialId, disclose[]}
  B->>S: POST /presentations/create {credential, disclose, audience, nonce}
  B->>S: POST /presentations/verify {presentation, nonce, audience}
  S-->>B: Pass / Fail
  B->>B: MediTrust rules: refill left? schedule? expiry?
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

### F6 · Scan Before You Consult

```mermaid
sequenceDiagram
  autonumber
  participant D as Doctor app
  participant W as verify-web (patient phone)
  participant B as Backend
  participant S as Setu
  D->>B: POST /api/doctor-sessions -> {sessionId}
  D->>D: show QR mt:doc:{sessionId} (refresh every 30 s)
  W->>B: POST /api/doctor-checks {sessionId}
  B-->>W: {checkId}
  B-->>D: pending check (D polls GET /api/doctor-sessions/{id})
  D->>B: POST /api/doctor-checks/{checkId}/respond (doctor taps Allow)
  B->>S: presentations/create (licence, audience=public verifier DID, nonce) + verify
  W->>B: GET /api/doctor-checks/{checkId} (poll)
  B-->>W: {status: verified, photoUrl, name, qualification, council}
```

## 4. Component responsibilities

| Component | Owner | Responsibilities |
| --- | --- | --- |
| Auth | M4 | Phone OTP (mocked in demo), staff login, WebAuthn registration/assertion, session tokens |
| Issuance service | M4 | Affiliation check, passkey check, IPFS upload, Setu issue for Rx, affiliations, licences, stockists, batches, bills |
| Revocation service | M4 | Issuer-only revocation (docs/11), reason log, banned-formulation list, review queue, evidence-pack validation |
| Presentation broker | M4 | Create requests (nonce, audience), accept vault responses, call Setu create + verify |
| Verification service | M4 | Setu verify + MediTrust rules (refills, schedule, verifier licence, recall) |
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
