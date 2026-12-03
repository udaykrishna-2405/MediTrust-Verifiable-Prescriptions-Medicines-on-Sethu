# 08 · Team modules

**Five modules, five owners. Each brief says exactly what to build, what not to build, what you
depend on, and how we know it is done.** If your work needs something not listed here, open a
"Contract change" issue before building it.

Shared rules for every module:
- Stack: React 18 + Vite + TypeScript + Tailwind for apps; Node 20 + Express + TypeScript for the backend.
- Import types, QR codecs, disclosure map and error codes only from `@meditrust/shared`.
- Talk to the backend only through `contracts/openapi.yaml` (use the Prism mock until it is live).
- Mobile-first layouts (360 px wide), large tap targets, Tamil / Hindi / English strings via `react-i18next` for the vault and verify-web.
- No PII in logs, URLs or localStorage (vault uses IndexedDB only).

---

## M1 · Doctor and hospital app — `apps/doctor` (Person 1)

**Goal:** a doctor authorises a prescription with their own passkey in under 30 seconds (the hospital issues it), and can prove their licence to anyone with a permanent Doctor Identity QR.

### Build
1. Staff login (`/auth/staff/login`), role `doctor` or `hospital_admin`.
2. Passkey enrolment on first login (`/webauthn/register/*`) using `@simplewebauthn/browser`; the backend binds it to the doctor's own DID. Show "Your DID: did:sethu:…" and the licence status ("Demo regulator").
3. **New prescription screen**
   - Scan the patient's `mt:pat` QR (from the vault) to get `patientDid`; manual DID paste as fallback.
   - Patient fields: name, age band (`0-5`, `6-12`, `13-17`, `18-59`, `60+`), weight (required if age band is `0-5` or `6-12`), diagnosis.
   - Drug picker from `demo/fixtures.json` templates: generic, strength, form, dosage, quantity, max per fill, schedule (H / H1 / X).
   - One drug per prescription credential; "Add another drug" repeats the call.
   - **Review** → `POST /prescriptions/drafts` → show the `summary` lines and "Signing prescription <contentHashShort>…". Errors: `PRACTITIONER_LICENCE_INACTIVE`, `AFFILIATION_REVOKED`, `NO_PRESCRIBING_RIGHTS`.
   - **Authorise** → `navigator.credentials.get(webauthnOptions)` (challenge is the content hash; do not build your own challenge) → `POST /prescriptions {draftId, passkeyAssertion}`. On `DRAFT_EXPIRED` go back to Review.
   - Success screen: rx id, "Sent to patient's vault", the unique **Prescription Verification QR** (`rxQr`, rendered with `verifyUrl`), printable view with both the Prescription QR and the paper-fallback QR, and "Authorised by Dr. A (reg no) · issued by City Hospital".
4. **History**: `GET /prescriptions` (drug, status, quantity left); Cancel button → `/prescriptions/{rxId}/cancel`.
5. **My Doctor Identity QR (F6)**: permanent QR from `verifyWebUrl(base, 'doc', {v: 1, did})` (no API call to build it), plus a printable badge / clinic-door sheet. Beside it, `GET /doctors/{myDid}` shows what patients will see.
5b. **Live check requests**: poll `GET /doctor-checks` every 2 s while the app is open; show "A patient wants to confirm you — code 4821" → passkey → `POST /doctor-checks/{checkId}/respond {allow, passkeyAssertion}`; Decline sends `allow: false`.
6. **Hospital billing tab** (role `hospital_admin`): scan patient QR, enter line items, amount, GST, diagnosis code → `POST /bills`; revoke a bill → `POST /bills/{billNo}/revoke`.
7. **Doctors tab** (role `hospital_admin`): enter or scan the doctor's DID → `POST /affiliations {holderDid, designation, department, prescribingRights}`; the backend verifies the doctor's `PractitionerLicence` first and fills name and reg no (show `PRACTITIONER_LICENCE_MISSING` / `PRACTITIONER_LICENCE_INACTIVE` clearly). List (`GET /affiliations`), revoke with `doctor_left` / `prescribing_withdrawn` / `doctor_suspended_by_hospital` (`POST /affiliations/{id}/revoke`). Licence alerts (`practitioner_licence_revoked`) appear here.
8. Cancel with reason: the history Cancel button sends `{reasonCode: "cancelled_by_doctor" | "issued_in_error", reasonText}`.

### Do not build
Patient records, appointment booking, drug-interaction checks, e-prescription templates beyond the fixtures.

### Depends on
M4 endpoints above; `demo/fixtures.json` drug templates; M5 seeds doctor and hospital-admin accounts.

### Done when
- [ ] Dr. A authorises an H1 prescription with a fingerprint; it appears in Asha's vault with its Prescription QR.
- [ ] After the regulator suspends Dr. B's licence, Dr. B's Review fails with `PRACTITIONER_LICENCE_INACTIVE`; after a hospital revokes an affiliation, `AFFILIATION_REVOKED`.
- [ ] A hospital admin cannot affiliate a DID without an active PractitionerLicence.
- [ ] Doctor Identity QR opens verify-web from a normal camera, and the live check (match code + passkey) completes on a phone.
- [ ] Hospital bill reaches the vault.

---

## M2 · Patient vault — `apps/vault` (Person 2)

**Goal:** the patient holds everything on their phone, shares only what each verifier needs, and is warned about recalls.

### Build
1. **Onboarding (F0)**: phone → `/auth/otp/request` → OTP → `/auth/otp/verify`; store token + DID in IndexedDB `profile`. Profile: name, age band, weight, language.
2. **My ID**: show `mt:pat` QR for doctors and billing.
3. **Inbox sync**: on open and every 30 s, `GET /vault/credentials` → save to `credentials` store → `POST /vault/credentials/ack`. Index receipt batch numbers into `receipts_index`.
4. **Wallet list**: cards per credential type (Prescription, Bill/Receipt, Licence not shown to patients). Prescription card: drug, dose, quantity left (from claims + last known), expiry, "Authorised by Dr. A · issued by City Hospital", the **Prescription Verification QR** (large, for the pharmacist to scan), printable PDF (decrypt from IPFS gateway with stored key).
5. **Scan to share (F2, F3)**
   - Scan `mt:req` → `GET /presentation-requests/{id}`, **or** pick up a request from the inbox (`GET /vault/requests`, polled every 3 s while a prescription is open) created when the pharmacist scanned this prescription's QR.
   - If `verifier.licence.status !== "active"` for purpose `dispense`, block with "This pharmacy is not licensed".
   - Let the patient pick the matching credential (filter by `acceptedSchemas`).
   - Consent screen: "Pharmacy X will see: … Hidden: …" built from `disclosure.ts`.
   - Approve → `POST /presentation-requests/{id}/respond` → show result.
   - Save to `consents` store.
6. **Medicine origin view**: for each receipt, list items with batch and seller; tapping a pack serial shows "Sold to you by Pharmacy X on <date>" (matched locally).
7. **Recalls and bans (F5)**: on open and every 60 s, `GET /recalls?since=` and `GET /banned-formulations` → match `receipts_index` (batch numbers) and receipt items (generic names) → full-screen alert with batch, public reason text, "Stop using this medicine", voice readout.
8. **Evidence pack (F8, docs/11 §6)**: for a receipt whose batch was revoked before the receipt's `issued_at`, offer "Export evidence" (JSON: receipt credential, `GET /credentials/{batchCredentialId}/status`, pack verify result) and "Report pharmacy" → `POST /reports {kind: "pharmacy", evidence}`. Never include the diagnosis.
8. Languages: Tamil, Hindi, English; voice readout via Web Speech API for alerts and consent.

### Do not build
Self-custody `did:key` signing (v2 stretch, only after everything else), chat, reminders beyond a simple dose list, cloud backup.

### Depends on
M4 endpoints; `@meditrust/shared` (`qr.ts`, `disclosure.ts`, types).

### Done when
- [ ] New user onboards with mock OTP `123456` and sees an empty vault.
- [ ] A prescription from M1 appears within 30 s.
- [ ] Sharing with Pharmacy X never shows `diagnosis` as shared.
- [ ] Employer claim shares no `items`.
- [ ] Recalling batch PX22 triggers the alert on Asha's phone within 60 s, showing the reason.
- [ ] A receipt for a batch revoked before the sale produces a valid evidence pack and a report in the regulator's queue.

---

## M3 · Pharmacy app + public verify — `apps/pharmacy`, `apps/verify-web` (Person 3)

**Goal:** a pharmacist verifies and dispenses in under 10 seconds; anyone can check a medicine, a doctor or a prescription with only a phone camera.

### Build — pharmacy
1. Staff login (`pharmacist`).
2. **New sale**: either scan the patient's Prescription QR (`mt:rx`) → `GET /rx-verify/{token}` for a quick status → `POST /presentation-requests {purpose: "dispense", rxToken}` ("Waiting for the patient to approve on their phone"), or `POST /presentation-requests {purpose: "dispense"}` → show `mt:req` QR with a 120 s countdown. Then poll `GET /presentation-requests/{id}`.
3. **Result panel**: green/red with each check (`signature`, `issuer approved`, `not revoked`, `nonce`, `refills left`, `not expired`, `doctor_passkey`, `doctor_did_proof`, `prescriber_licence_active`), disclosed claims (drug, dose, quantity, patient name, prescriber name, reg no), quantity left. "Details" → `GET /doctor-authorisations/{doctor_authz_id}`. If `rx.prescriberReviewRequired`: amber banner; H1/X cannot be dispensed; others need a "I have reviewed this prescriber" tick sent as `pharmacistReviewedPrescriber: true`.
4. **Pack scan**: camera scan of `mt:pack` (or the wrapped URL) → `POST /packs/verify {context: "dispense"}` → list of scanned packs with status; block `recalled`, `banned`, `expired`, `suspected_clone`, `already_dispensed` and `unauthorised_seller` (no active stockist credential from that manufacturer), showing the reason text.
5. **Dispense**: quantity (≤ max per fill and ≤ left), unit price per item → `POST /dispenses` → "Receipt sent to patient's vault".
6. **Digital H1 register**: table of today's dispenses from the dispense responses (kept in memory/session; backend audit is the record).
7. **Stock in**: `POST /stock/receive {batchNo, quantity}`.
8. **Return to manufacturer**: `GET /stock/returns` (recalled, banned, unauthorised stock with reasons) → `POST /stock/return` when sent back.
9. **Authorisations panel**: show the pharmacy's licence and its stockist credentials (`GET /stockists`) with status.

### Build — verify-web (no login)
1. `/p/<payload>` pack page: decode, `POST /packs/verify {context: "public"}` with optional browser geolocation → big result card: Genuine / Recalled / Banned / Expired / Already dispensed elsewhere / Suspected clone / Invalid; maker, formulation version, batch, expiry, sold by, sold on, revocation reason; Report button.
2. `/d/<payload>` **Doctor Identity** page: `GET /doctors/{did}` → card with photo, name, reg no, council, qualification, specialty, "Demo regulator" label, active hospitals and live status. Amber "Licence valid — compare the photo" until confirmed; **Confirm in person** → `POST /doctor-checks {doctorDid}` → show the match code → poll → green "Verified now". Red for suspended / revoked / expired / unknown + Report.
2b. `/r/<payload>` **Prescription** page: `GET /rx-verify/{token}` → outcome card: issued by, authorised by (passkey ✓, DID proof ✓), prescriber licence now, dispensing status and fills, valid until. Never shows drug, diagnosis or patient.
3. `/claim` page (insurer login): create `claim-insurer` / `claim-employer` / `claim-gst` request QR, poll, show disclosed fields only.
4. `/rx#cid=…&k=…` paper fallback: fetch from IPFS gateway, decrypt in browser, show PDF.

### Do not build
Inventory management, billing software features, payment, printing pipelines.

### Depends on
M4 endpoints; `qr.ts`, `merkle.ts` (read-only), `disclosure.ts`.

### Done when
- [ ] Dispense flow completes end to end on two phones in under 10 s after the patient taps Approve.
- [ ] The same prescription at a second pharmacy shows `RX_USED_UP` (or refills left).
- [ ] A copied pack QR scanned after its genuine sale shows "Already dispensed elsewhere".
- [ ] Doctor Identity and Prescription pages work from a normal phone camera scan (no app).
- [ ] Scanning Asha's Prescription QR at the counter pops the request on her phone.
- [ ] A prescription whose prescriber was suspended after issue is blocked for H1/X and needs review for others.

---

## M4 · Backend services — `services/backend` (Person 4)

**Goal:** implement `contracts/openapi.yaml` exactly, be the only component that talks to Setu and IPFS, and store no patient health data.

### Build
1. Express + TypeScript app, `zod` validation from shared schemas, error format from `errors.ts`.
2. Postgres schema `db/schema.sql`, migrations via plain SQL files; Redis for nonces, OTP, rate limits.
3. **Setu client** (`src/setu/`): interface in `docs/03` §3, live implementation + `SETU_MOCK=true` in-memory mock with the same behaviour (signatures faked, revocation honoured, nonce/audience checked).
4. **Auth**: OTP (mock `123456` when `OTP_MOCK=true`), staff login (bcrypt), session tokens (JWT, 12 h), WebAuthn via `@simplewebauthn/server`.
5. **Issuance**: prescriptions in two steps (draft with licence + affiliation gate and `rxContentHash` from shared; authorise with passkey verification against the DID-bound passkey, DID proof via `createPresentation` with nonce = content hash, store `doctor_authorisations`, then issue), practitioner licences, affiliations (after an `affiliation-onboarding` presentation of the doctor's licence), pharmacy licences, stockists, batches (Merkle + IPFS manifest, batch twin DID as holder), bills, receipts on dispense (with `issued_at`). Every issued patient credential goes to `vault_outbox`.
5b. **Revocation service (docs/11)**: one internal `revoke(credentialId, reasonCode, reasonText, caller)` that refuses unless the caller's org DID is the issuer (`NOT_ISSUER`), checks the reason code against `REVOCATION_REASONS`, flips the Setu bit, writes `revocations` + audit entry, and updates the cache table. All revoke/cancel/recall endpoints call it. Plus banned-formulation list, review queue, evidence-pack validation (re-verify receipt signature and compare `issued_at` with `revoked_at`).
6. **Presentation broker + verification**: requests, respond (enforce `disclosure.ts`), Setu create + verify, MediTrust rules (verifier licence, refills, schedule, expiry, recall, ban, stockist), result stored on the request.
7. **Refill counter** with atomic decrement; revoke at zero.
8. **Packs**: verify proof, batch status, sales lookup, scan logging, clone rules (`docs/04` #12), alerts.
9. **Recalls**: revoke batch credential with reason, deactivate batch DID, public recall feed; stock returns list.
10. **Doctor identity**: `GET /doctors/{did}` (status from `getCredentialStatus` if Setu has it, else the revocation log), live checks with match code and passkey; **Prescription QR**: verify tokens (store only `sha256`), `GET /rx-verify/{token}`, vault inbox routing. Reports, regulator alerts (incl. `practitioner_licence_revoked` to affiliated hospitals), stock vs sales.
11. **Audit chain** for dispenses, revocations, bans, stockist issues, returns, review decisions; `/audit/verify`.
12. IPFS client (Kubo HTTP API) with AES-256-GCM helpers.
13. Seed script `npm run seed` → staff users and demo data from `demo/fixtures.json` (works in mock and live modes; in live mode it **reuses** DIDs from `.env`, never creates new ones).

### Do not build
Admin UIs, multi-tenant orgs, email sending, real SMS (mock OTP is enough).

### Depends on
M5 for live Setu DIDs/schema ids in `.env`; nothing else.

### Done when
- [ ] All endpoints in `openapi.yaml` respond per contract (Prism contract tests pass: `npm run test:contract`).
- [ ] Full demo runs with `SETU_MOCK=true` and with live Setu.
- [ ] `grep`-style review: no table or log contains diagnosis, items, names or phone numbers (drafts are encrypted and deleted within 10 minutes).
- [ ] Changing any field after the doctor signed gives `AUTHORISATION_MISMATCH`; `content_hash` matches `rxContentHash` from shared.
- [ ] Revocation path works (or documented fallback if the sandbox has no revoke endpoint — see open questions).

---

## M5 · Setu setup, regulator view, demo — `scripts/`, `apps/regulator`, `demo/`, `docs/` (Person 5)

**Goal:** the Setu sandbox is configured correctly once, the regulator (government) and manufacturer can drive their own revocations, and the demo runs without surprises.

### Build
1. **Setu bootstrap (day one)** — follow `docs/03` §8: API key, DIDs, schemas, issuer approvals, licences. Record every id in the team's private `.env.shared`.
2. `scripts/setu-bootstrap.md` checklist updated with real ids (no secrets).
3. **Regulator view** (`apps/regulator`)
   - Doctors tab (regulator, **labelled "Demo regulator"**): issue `PractitionerLicence` to a doctor DID (`POST /practitioner-licences`), list with status, Revoke with `licence_suspended` / `removed_from_register` / `not_renewed` / `issued_in_error`.
   - Licences tab (regulator): issue pharmacy licences, list with status, Revoke with reason code + text.
   - Bans tab (regulator): add banned formulations.
   - Review queue (regulator): manufacturer and patient reports, evidence validity, Actioned / Dismissed (revoking a licence is a separate Revoke).
   - Batches tab (manufacturer role): create batch → download pack QR sheet (PDF or PNG grid) for printing on demo strips.
   - Recalls tab (manufacturer): revoke own batch with `quality_recall` / `formulation_discontinued` + text + severity.
   - Stockists tab (manufacturer): authorise a licensed pharmacy, list, revoke with reason; file a report to the regulator.
   - Alerts tab: list + Leaflet map of clone alerts and reports.
   - Stock vs sales tab: table with the gap highlighted.
4. **Demo**: `demo/fixtures.json` (people, drugs, batches), printed pack QR stickers, two phones + laptop setup, rehearsal of `docs/07-demo-script.md`, backup video.
5. **Docs and pitch**: keep docs current, slides, threat model slide, submission form.

### Do not build
A general admin panel, user management UI beyond licences.

### Depends on
M4 endpoints; organisers for approvals.

### Done when
- [ ] All DIDs, schemas and approvals exist in the sandbox and are listed in `.env.shared`.
- [ ] Revoking Pharmacy Y's stockist credential blocks PharmaCo sales there and raises a regulator alert.
- [ ] Recalling PX22 / discontinuing SR13 triggers vault alerts (with reasons) and pharmacy blocks.
- [ ] A manufacturer cannot revoke a pharmacy licence (`NOT_ISSUER`), and a hospital cannot revoke a practitioner licence.
- [ ] Suspending Dr. B's licence turns his Doctor Identity page red and alerts Sunrise Hospital.
- [ ] Demo rehearsed twice end to end; backup video recorded.

---

## Integration plan

| Phase | Goal | Exit check |
| --- | --- | --- |
| P0 · Contracts frozen | Everyone agrees on `openapi.yaml`, schemas, shared types | v0.1 tag on `main` |
| P1 · Build on mocks | Apps work against Prism; backend works with `SETU_MOCK=true` | Each module's own checks pass |
| P2 · Integrate | Apps point at the real backend (mock Setu) | Demo script steps 1–10 pass on mock Setu |
| P3 · Go live | Backend on live Setu with bootstrapped DIDs | Demo passes on live Setu |
| P4 · Polish | Languages, print sheets, slides, rehearsal | Two clean rehearsals |

A contract change after P0 needs approval from M4 and every module that calls the changed endpoint.
