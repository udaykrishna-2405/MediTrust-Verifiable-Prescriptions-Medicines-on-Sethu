-- MediTrust backend schema (contract v1.0, decisions 010, 011). Owner: P1.
-- Works on plain Postgres 16 and on Supabase (set DATABASE_URL).
-- No diagnoses, results, plaintext emails or patient names in clear: credentials live on Sethu and
-- in the patient's vault; patient names and presentation results are AES-GCM encrypted here.
-- Trust triangles: T0 health ID, T1 licences, T2 doctor orders, T3 records (report, receipt,
-- invoice), T4 medicine batches.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- accounts and sign-in (email + password) ----------
CREATE TABLE IF NOT EXISTS accounts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role             text NOT NULL CHECK (role IN ('patient','doctor','lab','pharmacist','regulator','manufacturer')),
  email_hash       char(64) UNIQUE NOT NULL,     -- sha256(lower(email) | EMAIL_PEPPER)
  password_hash    text NOT NULL,                -- scrypt
  display_name     text,                         -- staff only (clear)
  display_name_enc bytea,                        -- patients only (encrypted)
  did              text NOT NULL,                -- doctor/patient: own DID; others: organisation DID
  org_name         text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS accounts_did ON accounts (did);



CREATE TABLE IF NOT EXISTS sessions (
  token_hash  char(64) PRIMARY KEY,
  account_id  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '12 hours'
);

-- ---------- T1 licences (mirror; Sethu status is the truth) ----------
CREATE TABLE IF NOT EXISTS licences (
  credential_id   text PRIMARY KEY,
  licence_type    text NOT NULL CHECK (licence_type IN ('doctor','lab','pharmacy','manufacturer')),
  holder_did      text NOT NULL,
  holder_name     text NOT NULL,
  licence_no      text NOT NULL,
  authority       text NOT NULL,
  qualification   text,
  specialty       text,
  photo_ref       text,
  address         text,
  gstin           text,
  register_source text NOT NULL,
  status          text NOT NULL DEFAULT 'active',
  status_reason   text,
  valid_until     date NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS licences_holder ON licences (holder_did);

-- ---------- T0 health ID cards (index only) ----------
CREATE TABLE IF NOT EXISTS health_ids (
  credential_id text PRIMARY KEY,
  patient_did   text UNIQUE NOT NULL,
  health_id     text UNIQUE NOT NULL,        -- DEMO-HID-…, never a real ABHA number
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------- presentations ----------
CREATE TABLE IF NOT EXISTS presentation_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose          text NOT NULL,
  audience         text NOT NULL,             -- verifier DID
  nonce            text NOT NULL,
  verifier_account uuid NOT NULL REFERENCES accounts(id),
  holder_did       text,                      -- set when routed to a patient's inbox
  order_id_hash    char(64),
  status           text NOT NULL DEFAULT 'pending',   -- pending|responded|verified|failed|expired
  result_enc       bytea,                     -- encrypted VerificationResult, swept after 24 h
  used_at          timestamptz,               -- consumed by an order draft, dispense or report
  created_at       timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS pr_holder ON presentation_requests (holder_did) WHERE holder_did IS NOT NULL;

-- ---------- T2 doctor orders ----------
CREATE TABLE IF NOT EXISTS order_drafts (
  draft_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_account    uuid NOT NULL REFERENCES accounts(id),
  doctor_did        text NOT NULL,
  patient_did       text NOT NULL,
  content_hash      char(64) NOT NULL,
  payload_enc       bytea NOT NULL,
  used              boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);

CREATE TABLE IF NOT EXISTS doctor_authorisations (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_did              text NOT NULL,
  content_hash            char(64) UNIQUE NOT NULL,
  doctor_account          uuid REFERENCES accounts(id),
  approval_seal           char(64),         -- HMAC-SHA256 (SERVER_SECRET) over id|doctor_did|content_hash|authorised_at
  licence_credential_id   text NOT NULL,
  licence_status_at_issue text NOT NULL,
  authorised_at           timestamptz NOT NULL DEFAULT now()
);

-- The fill counter ("10 tablets, max 5 per visit"). Sethu holds the signed order and its status;
-- when quantity_left reaches 0 the backend revokes the order on Sethu (used_up).
CREATE TABLE IF NOT EXISTS orders (
  order_id_hash     char(64) PRIMARY KEY,
  order_id          uuid UNIQUE NOT NULL,     -- random, not personal data
  credential_id     text UNIQUE NOT NULL,
  order_type        text NOT NULL CHECK (order_type IN ('medicine','test')),
  doctor_did        text NOT NULL,
  holder_did        text NOT NULL,
  content_hash      char(64) NOT NULL,
  doctor_authz_id   uuid NOT NULL REFERENCES doctor_authorisations(id),
  verify_token_hash char(64) UNIQUE NOT NULL,
  verify_token_enc  bytea NOT NULL,           -- encrypted, so the patient's vault can show the Order QR
  title             text NOT NULL,            -- drug generic or test names (shown in doctor history)
  schedule          text,
  quantity_total    int,
  quantity_left     int CHECK (quantity_left >= 0),
  max_per_fill      int,
  fills             int NOT NULL DEFAULT 0,
  last_filled_at    timestamptz,
  status            text NOT NULL DEFAULT 'issued',   -- issued|partly_filled|used_up|expired|cancelled
  valid_until       date NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------- T3 records ----------
CREATE TABLE IF NOT EXISTS records (
  credential_id  text PRIMARY KEY,
  record_id      uuid UNIQUE NOT NULL,
  record_type    text NOT NULL CHECK (record_type IN ('test_report','receipt','invoice')),
  issuer_did     text NOT NULL,
  holder_did     text NOT NULL,
  order_id_hash  char(64),
  batch_nos      text[] NOT NULL DEFAULT '{}',
  total_amount   text,
  report_ref     text,
  report_key_enc bytea,                        -- lab report AES key, encrypted (delivered to the vault)
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS records_holder ON records (holder_did);
CREATE INDEX IF NOT EXISTS records_batches ON records USING gin (batch_nos);

CREATE TABLE IF NOT EXISTS dispenses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id_hash         char(64) NOT NULL REFERENCES orders(order_id_hash),
  pharmacy_did          text NOT NULL,
  quantity              int NOT NULL CHECK (quantity > 0),
  pack_serials          text[] NOT NULL DEFAULT '{}',
  batch_nos             text[] NOT NULL DEFAULT '{}',
  receipt_credential_id text NOT NULL,
  pharmacist_reviewed   boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now()
);

-- ---------- T4 batches ----------
CREATE TABLE IF NOT EXISTS batches (
  batch_no            text PRIMARY KEY,
  asset_id            text UNIQUE NOT NULL,
  metadata_hash       text NOT NULL,
  media_hash          text NOT NULL,
  merkle_root         char(64) NOT NULL,
  manufacturer_did    text NOT NULL,
  manufacturer_name   text NOT NULL,
  mfg_licence_no      text NOT NULL,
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

CREATE TABLE IF NOT EXISTS batch_dispatches (
  dispatch_id           text PRIMARY KEY,
  batch_no              text NOT NULL REFERENCES batches(batch_no),
  pharmacy_did          text NOT NULL,
  credential_id         text UNIQUE NOT NULL,
  invoice_credential_id text NOT NULL,
  quantity              int NOT NULL CHECK (quantity > 0),
  unit_price            text NOT NULL,
  total_amount          text NOT NULL,
  dispatched_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pack_sales (
  serial        text PRIMARY KEY,
  batch_no      text NOT NULL REFERENCES batches(batch_no),
  pharmacy_did  text NOT NULL,
  order_id_hash char(64),
  sold_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pack_scans (
  id         bigserial PRIMARY KEY,
  serial     text NOT NULL,
  context    text NOT NULL,
  result     text NOT NULL,
  geo_lat    double precision,
  geo_lng    double precision,
  scanned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pack_scans_serial ON pack_scans (serial, scanned_at);

CREATE TABLE IF NOT EXISTS recalls (
  id                 bigserial PRIMARY KEY,
  batch_no           text NOT NULL REFERENCES batches(batch_no),
  action             text NOT NULL,
  reason_code        text NOT NULL,
  reason_text        text NOT NULL,
  severity           text NOT NULL,
  pharmacies_notified int NOT NULL DEFAULT 0,
  patients_notified   int NOT NULL DEFAULT 0,
  at                 timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_returns (
  id           bigserial PRIMARY KEY,
  pharmacy_did text NOT NULL,
  batch_no     text NOT NULL REFERENCES batches(batch_no),
  quantity     int NOT NULL CHECK (quantity > 0),
  reason_code  text NOT NULL,
  returned_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------- files (encrypted lab reports, doctor photos) ----------
CREATE TABLE IF NOT EXISTS files (
  ref         text PRIMARY KEY,
  owner_did   text NOT NULL,
  media_type  text NOT NULL,
  sha256      char(64) NOT NULL,                -- of the ciphertext; also inside the credential
  ciphertext  bytea NOT NULL,                   -- iv || ciphertext || tag
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------- lifecycle log, checks, reports, alerts, audit ----------
CREATE TABLE IF NOT EXISTS status_changes (
  id            bigserial PRIMARY KEY,
  credential_id text NOT NULL,
  schema_id     text NOT NULL,
  issuer_did    text NOT NULL,
  issuer_name   text NOT NULL,
  action        text NOT NULL,
  reason_code   text NOT NULL,
  reason_text   text NOT NULL,
  visibility    text NOT NULL,
  changed_by    uuid REFERENCES accounts(id),
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS status_changes_at ON status_changes (at);

CREATE TABLE IF NOT EXISTS doctor_checks (
  check_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_did text NOT NULL,
  nonce      text NOT NULL,
  match_code char(4) NOT NULL,
  status     text NOT NULL DEFAULT 'pending',
  result     jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 seconds'
);

CREATE TABLE IF NOT EXISTS reports (
  id         bigserial PRIMARY KEY,
  kind       text NOT NULL,
  ref        text NOT NULL,
  note       text,
  evidence   jsonb,
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alerts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL,
  ref        text NOT NULL,
  detail     text NOT NULL,
  geo_lat    double precision,
  geo_lng    double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  seq          bigserial PRIMARY KEY,
  event        text NOT NULL,
  payload_hash char(64) NOT NULL,
  prev_hash    char(64) NOT NULL,
  hash         char(64) NOT NULL,
  at           timestamptz NOT NULL DEFAULT now()
);

-- Upgrade from the passkey version (v1.0 before 2026-12-05): drop passkey storage everywhere.
ALTER TABLE doctor_authorisations DROP COLUMN IF EXISTS webauthn_credential_id;
ALTER TABLE doctor_authorisations DROP COLUMN IF EXISTS authenticator_data;
ALTER TABLE doctor_authorisations DROP COLUMN IF EXISTS client_data_json;
ALTER TABLE doctor_authorisations DROP COLUMN IF EXISTS signature;
ALTER TABLE doctor_authorisations ADD COLUMN IF NOT EXISTS doctor_account uuid REFERENCES accounts(id);
ALTER TABLE doctor_authorisations ADD COLUMN IF NOT EXISTS approval_seal char(64);
ALTER TABLE accounts DROP COLUMN IF EXISTS passkey_required;
-- Repeat shipments of a batch to the same pharmacy are allowed (2026-12-05).
ALTER TABLE batch_dispatches DROP CONSTRAINT IF EXISTS batch_dispatches_batch_no_pharmacy_did_key;
DROP TABLE IF EXISTS pending_logins;
DROP TABLE IF EXISTS webauthn_credentials;

-- In-memory-like state of the MOCK Sethu client (SETHU_MOCK=true only). Never used in live mode.
CREATE TABLE IF NOT EXISTS sethu_mock (
  k text PRIMARY KEY,
  v jsonb NOT NULL
);

-- Supabase exposes public tables through its REST API: enable Row Level Security with no
-- policies so that API can read nothing. The backend (table owner) is unaffected.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- A doctor scanned the Record QR on a printed report: the request points at that record.
ALTER TABLE presentation_requests ADD COLUMN IF NOT EXISTS record_credential_id text;
