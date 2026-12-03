-- MediTrust backend schema (Tier 3b). No diagnoses, item lists, patient names or plaintext phones.
-- Owner: M4. Loaded automatically by docker compose on first start.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('doctor','hospital_admin','pharmacist','insurer','regulator','manufacturer');

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role          user_role NOT NULL,
  email         text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  display_name  text NOT NULL,
  did           text,                 -- personal DID (doctor holder DID)
  org_did       text,                 -- issuer / verifier DID they act for
  org_name      text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE patients (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash  char(64) UNIQUE NOT NULL,   -- sha256(phone + PHONE_PEPPER)
  did         text UNIQUE NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webauthn_credentials (
  credential_id text PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id),
  public_key    bytea NOT NULL,
  counter       bigint NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Credentials waiting for the vault; deleted on ack, swept after 7 days.
CREATE TABLE vault_outbox (
  credential_id     text PRIMARY KEY,
  patient_did       text NOT NULL,
  payload_encrypted bytea NOT NULL,      -- AES-GCM(VaultCredential JSON) with server key
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
CREATE INDEX ON vault_outbox (patient_did);

CREATE TABLE presentation_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose          text NOT NULL,
  audience         text NOT NULL,
  nonce            text NOT NULL,
  verifier_user_id uuid NOT NULL REFERENCES users(id),
  status           text NOT NULL DEFAULT 'pending',  -- pending|responded|verified|failed|expired
  result           jsonb,                             -- deleted after 24 h by sweeper
  rx_id_hash       char(64),
  created_at       timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL
);

CREATE TABLE prescriptions (
  rx_id_hash     char(64) PRIMARY KEY,   -- sha256(rx_id)
  credential_id  text UNIQUE NOT NULL,
  issuer_did     text NOT NULL,
  doctor_user_id uuid REFERENCES users(id),
  drug_generic   text NOT NULL,
  schedule       text NOT NULL,
  quantity_total int  NOT NULL CHECK (quantity_total > 0),
  quantity_left  int  NOT NULL CHECK (quantity_left >= 0),
  max_per_fill   int  NOT NULL CHECK (max_per_fill > 0),
  status         text NOT NULL DEFAULT 'issued',  -- issued|partly_dispensed|used_up|expired|cancelled
  valid_until    date NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dispenses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rx_id_hash            char(64) NOT NULL REFERENCES prescriptions(rx_id_hash),
  pharmacy_did          text NOT NULL,
  quantity              int NOT NULL CHECK (quantity > 0),
  pack_serials          text[] NOT NULL DEFAULT '{}',
  receipt_credential_id text,
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE batches (
  batch_no       text PRIMARY KEY,
  batch_did      text NOT NULL,
  credential_id  text UNIQUE NOT NULL,
  merkle_root    char(64) NOT NULL,
  manifest_cid   text,
  brand          text NOT NULL,
  generic        text NOT NULL,
  strength       text,
  formulation_version text NOT NULL,
  manufacturer   text NOT NULL,
  mfg_date       date NOT NULL,
  expiry_date    date NOT NULL,
  pack_count     int NOT NULL,
  status         text NOT NULL DEFAULT 'active',  -- active|recalled
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pack_sales (
  serial       text PRIMARY KEY,
  batch_no     text NOT NULL REFERENCES batches(batch_no),
  pharmacy_did text NOT NULL,
  rx_id_hash   char(64),
  sold_at      timestamptz NOT NULL DEFAULT now()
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

CREATE TABLE stock_receipts (
  id           bigserial PRIMARY KEY,
  pharmacy_did text NOT NULL,
  batch_no     text NOT NULL REFERENCES batches(batch_no),
  quantity     int NOT NULL CHECK (quantity > 0),
  received_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE recalls (
  batch_no    text PRIMARY KEY REFERENCES batches(batch_no),
  reason_code text NOT NULL,      -- quality_recall|formulation_discontinued|regulatory_ban
  reason_text text NOT NULL,
  severity    text NOT NULL,
  recalled_at timestamptz NOT NULL DEFAULT now()
);

-- Government pharmacy licences (issuer: Health Regulator)
CREATE TABLE licences (
  credential_id   text PRIMARY KEY,
  holder_did      text NOT NULL,
  org_did         text NOT NULL,          -- pharmacy issuer DID it belongs to (Pharmacy_X)
  subject_name    text NOT NULL,
  drug_licence_no text NOT NULL,
  status          text NOT NULL DEFAULT 'active',  -- active|revoked|expired
  valid_until     date NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON licences (org_did);

-- Doctor affiliations (issuer: hospital). A doctor may sign only while active.
CREATE TABLE affiliations (
  credential_id  text PRIMARY KEY,
  doctor_user_id uuid NOT NULL REFERENCES users(id),
  holder_did     text NOT NULL,
  hospital_did   text NOT NULL,
  doctor_name    text NOT NULL,
  photo_cid      text,
  status         text NOT NULL DEFAULT 'active',  -- active|revoked|expired
  valid_until    date NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON affiliations (doctor_user_id);

-- Authorised stockists (issuer: manufacturer)
CREATE TABLE stockists (
  credential_id    text PRIMARY KEY,
  manufacturer_did text NOT NULL,
  pharmacy_did     text NOT NULL,      -- pharmacy issuer DID (Pharmacy_X)
  pharmacy_name    text NOT NULL,
  product_scope    text NOT NULL DEFAULT 'all',
  status           text NOT NULL DEFAULT 'active',  -- active|revoked|expired
  valid_until      date NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON stockists (pharmacy_did, manufacturer_did);

-- Revocation log: reasons live here, not on Setu (docs/11 §3)
CREATE TABLE revocations (
  credential_id text PRIMARY KEY,
  schema_id     text NOT NULL,
  issuer_did    text NOT NULL,
  reason_code   text NOT NULL,
  reason_text   text NOT NULL,
  visibility    text NOT NULL,          -- public|restricted
  revoked_by    uuid REFERENCES users(id),
  revoked_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON revocations (revoked_at);

-- Regulator's signed banned-formulation list (applies to every manufacturer)
CREATE TABLE banned_formulations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  generic        text NOT NULL,
  strength       text,
  reason_text    text NOT NULL,
  effective_from date NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stock_returns (
  id           bigserial PRIMARY KEY,
  pharmacy_did text NOT NULL,
  batch_no     text NOT NULL REFERENCES batches(batch_no),
  quantity     int NOT NULL CHECK (quantity > 0),
  reason_code  text NOT NULL,
  returned_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bills (
  bill_no       text PRIMARY KEY,
  credential_id text UNIQUE NOT NULL,
  issuer_did    text NOT NULL,
  issued_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE doctor_check_sessions (
  session_id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_user_id uuid NOT NULL REFERENCES users(id),
  expires_at     timestamptz NOT NULL
);

CREATE TABLE doctor_checks (
  check_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES doctor_check_sessions(session_id),
  nonce      text NOT NULL,
  status     text NOT NULL DEFAULT 'pending',  -- pending|verified|failed|expired
  result     jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reports (
  id            bigserial PRIMARY KEY,
  kind          text NOT NULL,     -- doctor|pack|pharmacy
  ref           text NOT NULL,
  reporter_role text NOT NULL DEFAULT 'public',  -- public|patient|manufacturer|pharmacist
  note          text,
  evidence      jsonb,             -- evidence pack for pharmacy reports (receipt + statuses, no diagnosis)
  evidence_valid boolean,
  status        text NOT NULL DEFAULT 'open',    -- open|actioned|dismissed
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE alerts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL,     -- clone|doctor_report|pack_report|volume|stock_mismatch
  ref        text NOT NULL,
  detail     text NOT NULL,
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Hash chain: hash = sha256(prev_hash || event || payload_hash)
CREATE TABLE audit_log (
  seq          bigserial PRIMARY KEY,
  event        text NOT NULL,       -- dispense|revocation|ban|stockist_issue|return|review_decision
  payload_hash char(64) NOT NULL,
  prev_hash    char(64) NOT NULL,
  hash         char(64) NOT NULL,
  at           timestamptz NOT NULL DEFAULT now()
);
