# MediTrust database

PostgreSQL (local or Supabase). The schema is `services/backend/db/schema.sql`; `npm run db:init -w @meditrust/backend` creates it.

**What lives where.** Credentials (health IDs, licences, prescriptions, reports, receipts, invoices, batches) live on
**Sethu**, signed by each issuer's DID. Postgres keeps MediTrust's own working data and points at Sethu by credential ID.
No readable health data is stored: names, drafts, verification results and lab PDFs are encrypted (AES-256-GCM),
emails are peppered hashes and passwords are scrypt hashes.

```mermaid
erDiagram
  accounts ||--o{ sessions : "signs in"
  accounts ||--o{ order_drafts : "doctor writes"
  accounts ||--o{ presentation_requests : "verifier asks"
  order_drafts ||--|| doctor_authorisations : "doctor approves"
  doctor_authorisations ||--|| orders : "becomes"
  orders ||--o{ dispenses : "filled by pharmacy"
  orders ||--o| records : "test order -> lab report"
  dispenses ||--|| records : "receipt"
  records ||--o| files : "encrypted lab PDF"
  licences }o--|| accounts : "held by (DID)"
  health_ids }o--|| accounts : "patient (DID)"
  batches ||--o{ batch_dispatches : "shipped to pharmacy"
  batch_dispatches ||--|| records : "invoice"
  batches ||--o{ pack_sales : "packs sold"
  batches ||--o{ recalls : "recall / hold"
  batches ||--o{ stock_returns : "returned"
  pack_sales ||--o{ pack_scans : "scanned"
  status_changes }o--|| licences : "suspend / revoke / reinstate"

  accounts {
    uuid id PK
    text role "patient | doctor | lab | pharmacist | regulator | manufacturer"
    char email_hash "peppered hash"
    text password_hash "scrypt"
    bytea display_name_enc "encrypted"
    text did "Sethu DID"
    text org_name "hospital / organisation"
  }
  sessions {
    char token_hash PK
    uuid account_id FK
    timestamptz expires_at
  }
  licences {
    text credential_id PK "Sethu credential"
    text licence_type "doctor | lab | pharmacy | manufacturer"
    text holder_did
    text licence_no
    text status "active | suspended | revoked | expired"
    date valid_until
  }
  health_ids {
    text credential_id PK "Sethu credential"
    text patient_did
    text health_id
  }
  presentation_requests {
    uuid id PK
    text purpose
    uuid verifier_account FK
    text holder_did
    text status "pending | verified | failed | expired"
    bytea result_enc "encrypted"
  }
  order_drafts {
    uuid draft_id PK
    uuid doctor_account FK
    char content_hash
    bytea payload_enc "encrypted"
  }
  doctor_authorisations {
    uuid id PK
    text doctor_did
    char content_hash
    char approval_seal "HMAC"
  }
  orders {
    char order_id_hash PK
    text credential_id "Sethu credential"
    text order_type "medicine | test"
    text doctor_did
    text holder_did
    int quantity_total
    int quantity_left
    text status "issued | partly_filled | used_up | cancelled"
    date valid_until
  }
  records {
    text credential_id PK "Sethu credential"
    text record_type "test_report | receipt | invoice"
    text issuer_did
    text holder_did
    text report_ref FK
    bytea report_key_enc "encrypted"
  }
  files {
    text ref PK
    text owner_did
    bytea ciphertext "AES-256-GCM"
  }
  dispenses {
    uuid id PK
    char order_id_hash FK
    text pharmacy_did
    int quantity
    text receipt_credential_id FK
  }
  batches {
    text batch_no PK
    text asset_id "Sethu asset"
    char merkle_root
    text manufacturer_did
    date expiry_date
    int pack_count
    text status "active | on_hold | recalled"
  }
  batch_dispatches {
    text dispatch_id PK
    text batch_no FK
    text pharmacy_did
    text credential_id "batch credential"
    text invoice_credential_id FK
    int quantity
  }
  pack_sales {
    text serial PK
    text batch_no FK
    text pharmacy_did
  }
  pack_scans {
    bigserial id PK
    text serial FK
    text result
  }
  recalls {
    bigserial id PK
    text batch_no FK
    text action "recall | hold"
    int patients_notified
  }
  stock_returns {
    bigserial id PK
    text batch_no FK
    int quantity
  }
  status_changes {
    bigserial id PK
    text credential_id
    text action "suspend | revoke | reinstate"
    text reason_code
  }
```

Supporting tables not drawn: `doctor_checks` (live doctor-QR checks), `reports` (public "report a problem"),
`alerts` (regulator alerts), `audit_log` (hash-chained audit trail) and `sethu_mock` (offline mode only).
