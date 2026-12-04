# 02 · Architecture

**Sethu holds DIDs, schemas, issuer approvals, credentials, their status and batch assets; our backend
holds accounts, counters, logs and encrypted files; the patient's phone is where they consent. Five
credentials (T0 health ID, T1–T4) share that one ledger.**

## 1. Trust triangles on Sethu

![Four MediTrust trust triangles around the Sethu ledger](assets/trust-triangles.svg)

| # | Issuer | Holder | Verifier | Schema | Who revokes / suspends |
| --- | --- | --- | --- | --- | --- |
| T1 | Government (demo regulator) | Doctor, lab, pharmacy, manufacturer | Patient, each other | `sudophish-licence-v1` | Government |
| T2 | Doctor's own DID | Patient | Pharmacy / lab | `sudophish-order-v1` | Doctor (cancel), backend for the doctor when used up |
| T3 | Lab / pharmacy | Patient | Doctor, insurer, employer | `sudophish-record-v1` | Lab / pharmacy |
| T4 | Manufacturer | Pharmacy | Pharmacy counter, patient via receipt | `sudophish-batch-v1` + asset | Manufacturer |

- **Off Sethu:** credentials travel issuer → holder → verifier as SD-JWT / VC-JWT. Names, drugs and
  results never go on the ledger.
- **Writes to Sethu:** DIDs, schemas, issuer approvals (bootstrap), issued credentials, status changes
  (revoke / suspend / reinstate), batch assets and their transfers.
- **Reads from Sethu:** `POST /v1/verify` checks format, signature, issuer DID active, issuer approved,
  schema, validity, revocation, suspension and holder binding; `GET /v1/credentials/{id}/status` gives
  live status for licence pages and our rules.

## 2. Components

```mermaid
flowchart TB
  subgraph C["Clients · React + Vite PWAs · @meditrust/ui + generated client"]
    DOC["Doctor<br/>health ID check, orders, history, Doctor QR"]
    LAB["Lab<br/>test orders → encrypted reports, counter QR"]
    VAULT["Vault<br/>health ID, orders, reports, receipts, consent, alerts"]
    PHARM["Pharmacy<br/>dispense, stock + invoices, returns, counter QR"]
    REG["Regulator + manufacturer<br/>licences, audit; batches, dispatch + invoice, recalls"]
    PUB["verify-web<br/>pack / order / doctor / counter pages, recalls"]
  end
  subgraph B["Backend · Node.js + Express"]
    AUTH[Auth: email + password, passkeys, sessions]
    HID[Health ID T0]
    FILES[Encrypted files]
    LIC[Licences T1]
    ORD[Orders T2: draft, passkey, issue]
    PRES[Presentation broker + rules]
    FUL[Fulfilment: dispense counter, lab report → T3]
    BAT[Batches T4: Merkle, assets, dispatch, recalls]
    LIFE[Lifecycle: revoke / suspend / reinstate]
    VLT[Vault outbox + recall alerts]
    AUD[Audit hash chain]
    SC[Sethu client · rate-limit queue]
  end
  PG[(Postgres)]
  subgraph S["Sethu /v1"]
    SD[DIDs] --- SS[Schemas + issuers] --- SCR[Credentials + status] --- SA[Assets]
  end
  C -->|HTTPS JSON, session token| B
  B --> PG
  SC -->|Bearer sk_sethu_… server-side| S
```

## 3. Where data lives

| Tier | Where | What | Never |
| --- | --- | --- | --- |
| 1 | Sethu | DIDs, schemas, issuer approvals, credential status, asset owner + history + metadata hash | Personal or medical data |
| 2 | Postgres `files` (AES-256-GCM ciphertext, per-file key) | Full lab report PDFs, doctor photos | Plaintext; the report key reaches only the patient's vault view |
| 3 | Patient's phone (vault) | Orders, reports, receipts (raw SD-JWTs + decoded claims), profile | — |
| 3b | Our Postgres | Accounts (email hash, scrypt password, encrypted name), passkeys, sessions (token hashes), order-id hashes, fill counters, licence mirror, health-ID index, batch / dispatch / invoice rows, status-change log, audit chain; drafts and presentation results encrypted | Readable diagnoses, results, emails |

Rules: (1) no PII on-chain; (2) no readable health data in Postgres or logs; (3) the Sethu key exists only in
the backend `.env`; (4) apps call only our backend, through the generated client.

## 4. Key sequences

### Order → dispense → receipt

```mermaid
sequenceDiagram
  participant D as Doctor app
  participant B as Backend
  participant S as Sethu
  participant V as Vault
  participant P as Pharmacy app
  D->>B: POST /api/orders/drafts
  B->>S: GET /v1/credentials/{licence}/status (active?)
  B-->>D: contentHash + WebAuthn options
  D->>B: POST /api/orders (passkey assertion over hash)
  B->>S: POST /v1/credentials (issuer = doctor DID, holder = patient)
  B-->>V: outbox: order credential
  P->>B: POST /api/presentation-requests {purpose: dispense, orderToken}
  V->>B: POST /respond {disclose: drug, dose, qty, name}
  B->>S: POST /v1/presentations, POST /v1/verify
  B->>B: rules: passkey, doctor licence now, fills left, verifier licensed
  B-->>P: result + checklist
  P->>B: POST /api/dispenses {qty 5, packs}
  B->>B: UPDATE orders SET quantity_left = 5
  B->>S: POST /v1/credentials (receipt, issuer = pharmacy, batch_nos)
  Note over B,S: when quantity_left hits 0 → POST /v1/credentials/{order}/revoke
```

### Batch → dispatch → recall reaches the patient

```mermaid
sequenceDiagram
  participant M as Manufacturer tab
  participant B as Backend
  participant S as Sethu
  participant P as Pharmacy
  participant V as Vault
  M->>B: POST /api/batches (PX22, 50 packs)
  B->>S: POST /v1/assets (metadata_hash incl. Merkle root)
  M->>B: POST /api/batches/PX22/dispatch {Pharmacy X}
  B->>S: GET status of Pharmacy X licence
  B->>S: POST /v1/assets/{id}/transfer + POST /v1/credentials (batch → Pharmacy X)
  Note over P,V: sale: receipt credential to the patient lists PX22
  M->>B: POST /api/recalls {PX22, recall}
  B->>S: POST /v1/credentials/{each dispatch}/revoke
  P->>B: verifyPack → recalled (sale blocked)
  V->>B: GET /api/vault/alerts → PX22 is on your receipt
```

## 5. Integration guarantees

One contract builder (`scripts/build-contract.py`) generates the OpenAPI file and the zod schemas;
`gen-client.mjs` generates the typed client; every app uses the same UI kit. CI fails on any drift
(`check:contract`), invalid contract, type error, test failure or broken build. Details: [docs/13](13-integration.md).
