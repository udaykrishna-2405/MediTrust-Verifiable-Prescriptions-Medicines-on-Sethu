-- MediTrust backend schema (contract v0.5, decision 010). Owner: P1 (P4 for batches/dispense).
-- No diagnoses, test results, patient names or plaintext phones are stored here. Credentials live
-- on Sethu and in the patient's vault; this database keeps only routing, counters and audit.
-- Four trust triangles: T1 licences, T2 doctor orders, T3 results & receipts, T4 medicine batches.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('doctor','lab','pharmacist','regulator','manufacturer');

-- Staff. A doctor acts through their own DID; labs, pharmacies, manufacturers and the regulator
-- act through their organisation DID.
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role          user_role NOT NULL,
  email         text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  display_name  text NOT NULL,
  did           text NOT NULL,        -- doctor: personal DID; others: organisation DID
  org_name      text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON users (did);

CREATE TABLE patients (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash  char(64) UNIQUE NOT NULL,   -- sha256(phone + PHONE_PEPPER)
  did         text UNIQUE NOT NULL,       -- Sethu DID, subject_type Human
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Doctor passkeys, bound to the doctor's DID. Only an assertion from a passkey bound to the
-- issuing doctor's DID can authorise an order.
CREATE TABLE webauthn_credentials (
  credential_id text PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id),
  bound_did     text NOT NULL,
  public_key    bytea NOT NULL,
  counter       bigint NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------- T1 licences (issuer: Health_Regulator_TN, demo) ----------
-- Mirror for listing and fast lookup; Sethu GET /v1/credentials/{id}/status is the truth.
CREATE TABLE licences (
  credential_id   text PRIMARY KEY,
  licence_type    text NOT NULL CHECK (licence_type IN ('doctor','lab','pharmacy','manufacturer')),
  holder_did      text NOT NULL,
  holder_name     text NOT NULL,
  licence_no      text NOT NULL,
  authority       text NOT NULL,
  register_source text NOT NULL,          -- 'DEMO-SEED'
  status          text NOT NULL DEFAULT 'active',  -- active|suspended|revoked|expired (cache)
  valid_until     date NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON licences (holder_did);
CREATE UNIQUE INDEX ON licences (licence_type, licence_no) WHERE status IN ('active','suspended');

-- ---------- T2 doctor orders (issuer: the doctor's own DID) ----------
-- Step 1. Claims are encrypted (patient name, diagnosis) and the row is deleted when signed or
-- after 5 minutes.
CREATE TABLE order_drafts (
  draft_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_user_id    uuid NOT NULL REFERENCES users(id),
  doctor_did        text NOT NULL,
  patient_did       text NOT NULL,
  content_hash      char(64) NOT NULL,
  payload_encrypted bytea NOT NULL,      -- AES-GCM(claims + salt) with server key
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);

-- The doctor's passkey approval of one content hash. No patient data: clientDataJSON holds only
-- the challenge (= content hash).
CREATE TABLE doctor_authorisations (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_did              text NOT NULL,
  content_hash            char(64) UNIQUE NOT NULL,
  webauthn_credential_id  text NOT NULL REFERENCES webauthn_credentials(credential_id),
  authenticator_data      text NOT NULL,  -- base64url
  client_data_json        text NOT NULL,  -- base64url
  signature               text NOT NULL,  -- base64url
  licence_credential_id   text NOT NULL REFERENCES licences(credential_id),
  licence_status_at_issue text NOT NULL,  -- from Sethu status check just before issuing
  authorised_at           timestamptz NOT NULL DEFAULT now()
);

-- Fill counter for each order. This is the "10 tablets, 5 per visit" counter: Sethu holds the
-- signed order and its revoked bit; this table holds how much is left. When it reaches 0 the
-- backend revokes the order on Sethu (reason used_up), so every pharmacy sees it as finished.
CREATE TABLE orders (
  order_id_hash     char(64) PRIMARY KEY,   -- sha256(order_id)
  credential_id     text UNIQUE NOT NULL,
  order_type        text NOT NULL CHECK (order_type IN ('medicine','test')),
  doctor_did        text NOT NULL,          -- issuer DID
  holder_did        text NOT NULL,          -- patient DID, routes vault inbox requests
  content_hash      char(64) NOT NULL,
  doctor_authz_id   uuid NOT NULL REFERENCES doctor_authorisations(id),
  verify_token_hash char(64) UNIQUE NOT NULL,  -- sha256(token in the Order QR); token not stored
  schedule          text,                   -- medicine only (needed for H1/X rules)
  quantity_total    int CHECK (quantity_total > 0),
  quantity_left     int CHECK (quantity_left >= 0),
  max_per_fill      int CHECK (max_per_fill > 0),
  fills             int NOT NULL DEFAULT 0,
  status            text NOT NULL DEFAULT 'issued',  -- issued|partly_filled|used_up|expired|cancelled
  valid_until       date NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT medicine_has_counter CHECK (order_type <> 'medicine' OR (quantity_total IS NOT NULL AND quantity_left IS NOT NULL AND max_per_fill IS NOT NULL))
);

-- ---------- presentations and vault ----------
CREATE TABLE presentation_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose          text NOT NULL,
  audience         text NOT NULL,          -- verifier DID
  nonce            text NOT NULL,
  verifier_user_id uuid NOT NULL REFERENCES users(id),
  status           text NOT NULL DEFAULT 'pending',  -- pending|responded|verified|failed|expired
  result           jsonb,                  -- deleted after 24 h by sweeper
  order_id_hash    char(64),
  holder_did       text,                   -- set when started from a scanned Order QR
  created_at       timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL
);
CREATE INDEX ON presentation_requests (holder_did) WHERE holder_did IS NOT NULL;

-- Credentials waiting for the vault to store locally; deleted on ack, swept after 7 days.
-- (Sethu GET /v1/credentials?role=held is the fallback source.)
CREATE TABLE vault_outbox (
  credential_id     text PRIMARY KEY,
  patient_did       text NOT NULL,
  payload_encrypted bytea NOT NULL,       -- AES-GCM(VaultCredential JSON) with server key
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
CREATE INDEX ON vault_outbox (patient_did);

-- ---------- T3 results and receipts (issuer: lab or pharmacy DID) ----------
-- Index only; the record itself is a credential in the patient's vault.
CREATE TABLE records (
  credential_id  text PRIMARY KEY,
  record_type    text NOT NULL CHECK (record_type IN ('test_report','receipt')),
  issuer_did     text NOT NULL,
  holder_did     text NOT NULL,
  order_id_hash  char(64) REFERENCES orders(order_id_hash),
  batch_nos      text[] NOT NULL DEFAULT '{}',   -- receipts: for recall matching (not personal data)
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON records USING gin (batch_nos);

CREATE TABLE dispenses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id_hash         char(64) NOT NULL REFERENCES orders(order_id_hash),
  pharmacy_did          text NOT NULL,
  quantity              int NOT NULL CHECK (quantity > 0),
  pack_serials          text[] NOT NULL DEFAULT '{}',
  batch_nos             text[] NOT NULL DEFAULT '{}',
  receipt_credential_id text NOT NULL REFERENCES records(credential_id),
  pharmacist_reviewed_prescriber boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now()
);

-- ---------- T4 medicine batches (issuer: manufacturer DID; batch = Sethu asset) ----------
CREATE TABLE batches (
  batch_no            text PRIMARY KEY,
  asset_id            text UNIQUE NOT NULL,     -- Sethu asset id, e.g. sudophish-batch-PX22
  metadata_hash       text NOT NULL,            -- 0x + 64 hex, registered on the asset
  merkle_root         char(64) NOT NULL,
  manufacturer_did    text NOT NULL,
  brand               text NOT NULL,
  generic             text NOT NULL,
  strength            text,
  formulation_version text NOT NULL,
  mfg_date            date NOT NULL,
  expiry_date         date NOT NULL,
  pack_count          int NOT NULL,
  status              text NOT NULL DEFAULT 'active',  -- active|on_hold|recalled
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- One row per batch sent to a pharmacy: the asset transfer plus the batch credential issued to it.
CREATE TABLE batch_dispatches (
  dispatch_id    text PRIMARY KEY,
  batch_no       text NOT NULL REFERENCES batches(batch_no),
  pharmacy_did   text NOT NULL,
  credential_id  text UNIQUE NOT NULL,
  quantity       int NOT NULL CHECK (quantity > 0),
  dispatched_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_no, pharmacy_did)
);

CREATE TABLE pack_sales (
  serial        text PRIMARY KEY,
  batch_no      text NOT NULL REFERENCES batches(batch_no),
  pharmacy_did  text NOT NULL,
  order_id_hash char(64),
  sold_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pack_scans (
  id         bigserial PRIMARY KEY,
  serial     text NOT NULL,
  context    text NOT NULL,          -- public|dispense
  result     text NOT NULL,
  geo_lat    double precision,
  geo_lng    double precision,
  scanned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON pack_scans (serial, scanned_at);

CREATE TABLE recalls (
  id          bigserial PRIMARY KEY,
  batch_no    text NOT NULL REFERENCES batches(batch_no),
  action      text NOT NULL,      -- recall|hold|release
  reason_code text NOT NULL,
  reason_text text NOT NULL,
  severity    text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stock_returns (
  id           bigserial PRIMARY KEY,
  pharmacy_did text NOT NULL,
  batch_no     text NOT NULL REFERENCES batches(batch_no),
  quantity     int NOT NULL CHECK (quantity > 0),
  reason_code  text NOT NULL,
  returned_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------- lifecycle log, checks, reports, audit ----------
-- Reasons live here, not on Sethu (Sethu stores only the status).
CREATE TABLE status_changes (
  id            bigserial PRIMARY KEY,
  credential_id text NOT NULL,
  schema_id     text NOT NULL,
  issuer_did    text NOT NULL,
  action        text NOT NULL,          -- revoked|suspended|reinstated
  reason_code   text NOT NULL,
  reason_text   text NOT NULL,
  visibility    text NOT NULL,          -- public|restricted
  changed_by    uuid REFERENCES users(id),
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON status_changes (at);
CREATE INDEX ON status_changes (credential_id);

-- Live checks started from the permanent Doctor Identity QR ("Confirm in person").
CREATE TABLE doctor_checks (
  check_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_did text NOT NULL,
  nonce      text NOT NULL,
  match_code char(4) NOT NULL,
  status     text NOT NULL DEFAULT 'pending',  -- pending|verified|failed|declined|expired
  result     jsonb,                            -- deleted after 24 h by sweeper
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '60 seconds'
);
CREATE INDEX ON doctor_checks (doctor_did, status);

CREATE TABLE reports (
  id            bigserial PRIMARY KEY,
  kind          text NOT NULL,     -- doctor|pack|pharmacy|lab
  ref           text NOT NULL,
  reporter_role text NOT NULL DEFAULT 'public',  -- public|patient|pharmacist
  note          text,
  evidence      jsonb,             -- receipt credential id + presentation; no diagnosis
  evidence_valid boolean,
  status        text NOT NULL DEFAULT 'open',    -- open|actioned|dismissed
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE alerts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL,     -- clone|doctor_report|pack_report|pharmacy_report|lab_report|licence_suspended|licence_revoked|volume
  ref        text NOT NULL,
  detail     text NOT NULL,
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Hash chain: hash = sha256(prev_hash || event || payload_hash)
CREATE TABLE audit_log (
  seq          bigserial PRIMARY KEY,
  event        text NOT NULL,       -- order_issue|dispense|test_report|status_change|licence_issue|dispatch|recall|return
  payload_hash char(64) NOT NULL,
  prev_hash    char(64) NOT NULL,
  hash         char(64) NOT NULL,
  at           timestamptz NOT NULL DEFAULT now()
);
