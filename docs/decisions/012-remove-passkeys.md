# 012 · Remove passkeys

**Status:** Accepted (2026-12-05). Supersedes the passkey parts of decisions 008, 010 and 011.

## Context

Passkeys (WebAuthn) added a second sign-in step, a Profile setup flow and device-bound keys. For the
hackathon demo they cost more than they gave: they need HTTPS on phones, each passkey lives on one
device and browser, and teammates kept getting locked out between machines. The team asked to remove
the concept completely.

## Decision

1. **Sign-in is one step for every role:** email + password (scrypt, peppered email hash, generic
   `LOGIN_FAILED`, rate-limited). `login` and `registerPatient` return the session token directly.
2. **The doctor's order approval** is a confirmation from the doctor's own signed-in session: the
   doctor reviews the draft and sends back its exact `contentHash` (`issueOrder {draftId,
   confirmContentHash}`). The backend stores a `doctor_authorisations` row sealed with
   HMAC-SHA256 under `SERVER_SECRET` over `id | doctor DID | content_hash | authorised_at`.
   Verifiers re-check the seal (`doctor_approval` check); an edited row → `authorisation_invalid`.
3. **"Confirm in person"** on the Doctor QR: the real doctor taps *Approve* on the matching code in
   their signed-in app; the backend presents the licence bound to the check nonce, as before.
4. Removed: `verifyPasskey`, `registerPasskey`, `skipPasskey`, `startPasskeySetup`, `addPasskey`,
   `User.hasPasskey`, the `webauthn_credentials` and `pending_logins` tables, the
   `PASSKEY_*` error codes, `@simplewebauthn/*`, `WEBAUTHN_*` settings. `db:init` drops the old tables
   and columns on existing databases (Supabase included).

## Consequences

- Contract v1.0.0 has 51 operations.
- The approval is as strong as the doctor's password and the server secret (not a device-held key).
  A stolen doctor password can issue orders until the account is reset; the regulator can still
  suspend the doctor's licence, which blocks ordering everywhere at once.
- The Sethu schema text for `sudophish-order-v1` (already registered) still describes
  `doctor_authz_id` as a "passkey approval"; the field and its meaning (id of the stored approval) are
  unchanged, so it is not re-registered.
