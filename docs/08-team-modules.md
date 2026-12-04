# 08 · Team modules

**Five modules, five owners. Each brief says exactly what to build, what not to build, what you
depend on, and how we know it is done.** If your work needs something not listed here, open a
"Contract change" issue before building it.

**Who owns what**

| Person | Modules | Folders |
| --- | --- | --- |
| P1 · Backend lead | M4 core (auth, Sethu client, licences, prescriptions, broker, verification, refill counter, revocation) + contracts | `services/backend`, `packages/shared`, `contracts/` |
| P2 · Issuer apps | M1 doctor app + M5 regulator / manufacturer view + Sethu console bootstrap | `apps/doctor`, `apps/regulator`, `scripts/` |
| P3 · Patient side | M2 vault + verify-web pages from M3 | `apps/vault`, `apps/verify-web` |
| P4 · Pharmacy + medicine | M3 pharmacy app + backend for batches, Merkle packs, clone watch, recalls, dispense records, PII guard | `apps/pharmacy`, `services/backend/src/{batches,packs,recalls}` |
| P5 · Presentation + QA | Brand (logo, colours in `packages/ui`), slides, demo video and props, docs, testing every flow | `packages/ui` (brand), `docs/`, `demo/` |

Shared rules for every module (full list: [`AGENTS.md`](../AGENTS.md)):
- Stack: React 19 + Vite + TypeScript with `@meditrust/ui` (no Tailwind or other UI libraries) for apps; Node 20 + Express + TypeScript for the backend.
- Call the backend only through the generated client (`api` in `src/api.ts`), see [docs/13](13-integration.md); build screens from the kit, see [docs/12](12-ui-design-system.md).
- Import types, QR codecs, disclosure map and error codes only from `@meditrust/shared`.
- Talk to the backend only through `contracts/openapi.yaml` (use the Prism mock until it is live).
- Four triangles only (decision 009): T1 doctor licence, T2 pharmacy licence, T3 prescription, T4 medicine batch.
- Mobile-first layouts (360 px wide), large tap targets, Tamil / Hindi / English strings via `react-i18next` for the vault and verify-web.
- No PII in logs, URLs or localStorage (vault uses IndexedDB only).

---

## M1 · Doctor and hospital app — `apps/doctor` (P2)

**Goal:** a doctor approves a prescription with their own passkey in under 30 seconds (the hospital
issues it, T3), and proves their licence (T1) with a permanent Doctor Identity QR.

### Build
1. Staff login (`/auth/staff/login`), role `doctor` or `hospital_admin`.
2. Passkey enrolment on first login (`/webauthn/register/*`) using `@simplewebauthn/browser`; the backend binds it to the doctor's own DID. Show "Your DID: did:sethu:…" and the licence status ("Demo regulator").
3. **New prescription screen**
   - Scan the patient's `mt:pat` QR (from the vault) to get `patientDid`; manual DID paste as fallback.
   - Patient fields: name, age band (`0-5`, `6-12`, `13-17`, `18-59`, `60+`), weight (required for `0-5` and `6-12`), diagnosis.
   - Drug picker from `demo/fixtures.json` templates: generic, strength, form, dosage, quantity, max per fill, schedule (OTC / H / H1 / X). One drug per prescription credential.
   - **Review** → `POST /prescriptions/drafts` → show the `summary` lines and "Signing prescription <contentHashShort>…". Errors: `PRACTITIONER_LICENCE_INACTIVE`, `NOT_ON_PRESCRIBER_LIST`.
   - **Approve** → `navigator.credentials.get(webauthnOptions)` (the challenge is the content hash; never build your own) → `POST /prescriptions {draftId, passkeyAssertion}`. On `DRAFT_EXPIRED` go back to Review.
   - Success screen: rx id, "Sent to patient's vault", the **Prescription QR** (`rxQr`, rendered with `verifyUrl`), printable view with the Prescription QR and the paper-fallback QR, "Approved by Dr. A (reg no) · issued by City Hospital".
4. **History**: `GET /prescriptions`; Cancel → `/prescriptions/{rxId}/cancel` with `cancelled_by_doctor` / `issued_in_error` + text.
5. **My Doctor Identity QR (F5)**: permanent QR from `verifyWebUrl(base, 'doc', {v: 1, did})` (no API call), printable badge / clinic-door sheet; beside it `GET /doctors/{myDid}` shows what patients see.
6. **Live check requests**: poll `GET /doctor-checks` every 2 s while open; "A patient wants to confirm you — code 4821" → passkey → `POST /doctor-checks/{checkId}/respond {allow, passkeyAssertion}`; Decline sends `allow: false`.
7. **Prescribers tab** (role `hospital_admin`): scan or paste a doctor DID → `POST /hospital/prescribers` (backend checks the T1 licence; show `PRACTITIONER_LICENCE_MISSING` / `_INACTIVE`), list with licence status, Remove → `/hospital/prescribers/{doctorDid}/remove`. Licence alerts (`practitioner_licence_revoked`) appear here.

### Do not build
Patient records, appointments, bills, drug-interaction checks, templates beyond the fixtures.

### Depends on
M4 endpoints above; `demo/fixtures.json` drug templates; M5 seeds doctor and hospital-admin accounts.

### Done when
- [ ] Dr. A approves an H1 prescription with a fingerprint; it appears in Asha's vault with its Prescription QR.
- [ ] After the regulator suspends Dr. B's licence, Dr. B's Review fails with `PRACTITIONER_LICENCE_INACTIVE`; after the admin removes him, `NOT_ON_PRESCRIBER_LIST`.
- [ ] The admin cannot add a DID without an active licence.
- [ ] Doctor Identity QR opens verify-web from a normal camera; the live check (match code + passkey) completes on a phone.

---

## M2 · Patient vault — `apps/vault` (P3)

**Goal:** the patient holds prescriptions on their phone, shares them only with licensed pharmacies
and never the diagnosis, and is warned about recalls.

### Build
1. **Onboarding (F0)**: phone → `/auth/otp/request` → OTP → `/auth/otp/verify`; store token + DID in IndexedDB `profile`. Profile: name, age band, weight, language.
2. **My ID**: show the `mt:pat` QR for doctors.
3. **Inbox sync**: on open and every 30 s, `GET /vault/credentials` and `GET /vault/dispenses` → save to `credentials` / `dispenses` stores (index batch numbers in `batch_index`) → `POST /vault/credentials/ack {credentialIds, dispenseIds}`.
4. **Prescription cards**: drug, dose, quantity left, expiry, "Approved by Dr. A · issued by City Hospital", the **Prescription QR** (large, for the pharmacist to scan), printable PDF (decrypt from the IPFS gateway with the stored key).
5. **Share with a pharmacy (F2)**
   - Pick up a request from the inbox (`GET /vault/requests`, polled every 3 s while a prescription is open), **or** scan `mt:req` → `GET /presentation-requests/{id}`.
   - If `verifier.licence.status !== "active"`, block with "This pharmacy is not licensed" (T2).
   - Consent screen: "Pharmacy X will see: … Hidden: diagnosis" built from `disclosure.ts`.
   - Approve → `POST /presentation-requests/{id}/respond` → show result; save to `consents`.
6. **My medicines**: dispense records with pharmacy, batch and date.
7. **Recalls (F4)**: on open and every 60 s, `GET /recalls?since=` → match `batch_index` → full-screen alert with batch, public reason, "Stop using this medicine", voice readout.
8. **Evidence pack**: for a dispense record whose batch was revoked before `dispensedAt`, offer "Export evidence" (dispense record + `GET /credentials/{batchCredentialId}/status`) and "Report pharmacy" → `POST /reports {kind: "pharmacy", evidence}`. Never include the diagnosis.
9. Languages: Tamil, Hindi, English; voice readout via Web Speech API for alerts and consent.

### Do not build
Self-custody `did:key` signing (v2 stretch), bills, claims, chat, reminders, cloud backup.

### Depends on
M4 endpoints; `@meditrust/shared` (`qr.ts`, `disclosure.ts`, types).

### Done when
- [ ] New user onboards with mock OTP `123456` and sees an empty vault.
- [ ] A prescription from M1 appears within 30 s.
- [ ] Sharing with Pharmacy X never shows `diagnosis` as shared; an unlicensed pharmacy is blocked.
- [ ] Recalling batch PX22 triggers the alert on Asha's phone within 60 s, with the reason.

---

## M3 · Pharmacy app + public verify — `apps/pharmacy` (P4), `apps/verify-web` (P3)

**Goal:** a pharmacist verifies and dispenses in under 10 seconds; anyone can check a doctor, a
prescription or a medicine with only a phone camera.

### Build — pharmacy
1. Staff login (`pharmacist`).
2. **New sale**: scan the patient's Prescription QR (`mt:rx`) → `GET /rx-verify/{token}` for a quick status → `POST /presentation-requests {purpose: "dispense", rxToken}` ("Waiting for the patient to approve on their phone"); or `POST /presentation-requests {purpose: "dispense"}` → show `mt:req` QR with a 120 s countdown. Then poll `GET /presentation-requests/{id}`.
3. **Result panel**: each check green/red (`signature`, `issuer_approved`, `not_revoked`, `nonce`, `refills_left`, `not_expired`, `doctor_passkey`, `prescriber_licence_active`), disclosed claims, quantity left. "Details" → `GET /doctor-authorisations/{doctor_authz_id}`. If `rx.prescriberReviewRequired`: amber banner; H1/X cannot be dispensed; others need an "I have reviewed this prescriber" tick sent as `pharmacistReviewedPrescriber: true`.
4. **Pack scan (T4)**: scan `mt:pack` (or the wrapped URL) → `POST /packs/verify {context: "dispense"}`; block `recalled`, `expired`, `suspected_clone`, `already_dispensed` with the reason text.
5. **Dispense**: quantity (≤ max per fill and ≤ left), unit price per item → `POST /dispenses` → "Dispense record sent to the patient's vault".
6. **Digital H1 register**: today's dispenses (session view; the backend audit is the record).
7. **Return to manufacturer**: `GET /stock/returns` → `POST /stock/return` when sent back.

### Build — verify-web (no login)
1. `/d/<payload>` **Doctor Identity** page (T1): `GET /doctors/{did}` → photo, name, reg no, council, qualification, "Demo regulator", live status. Amber "Licence valid — compare the photo"; **Confirm in person** → `POST /doctor-checks` → show match code → poll → green "Verified now". Red for suspended / revoked / expired / unknown + Report.
2. `/r/<payload>` **Prescription** page (T3): `GET /rx-verify/{token}` → issued by, approved by (passkey ✓), prescriber licence now, dispensing status, valid until. Never shows drug, diagnosis or patient.
3. `/p/<payload>` **pack** page (T4): `POST /packs/verify {context: "public"}` with optional geolocation → Genuine / Recalled / Expired / Already dispensed elsewhere / Suspected clone / Invalid; maker, formulation version, batch, expiry, revocation reason; Report.
4. `/rx#cid=…&k=…` paper fallback: fetch from the IPFS gateway, decrypt in the browser, show the PDF.

### Do not build
Inventory management, billing, payment, printing pipelines, claim pages.

### Depends on
M4 endpoints; `qr.ts`, `merkle.ts` (read-only), `disclosure.ts`.

### Done when
- [ ] Dispense completes end to end on two phones in under 10 s after the patient taps Approve.
- [ ] The same prescription at a second pharmacy shows `RX_USED_UP` (or refills left).
- [ ] A copied pack QR scanned after its genuine sale shows "Already dispensed elsewhere".
- [ ] All three verify-web pages work from a normal phone camera (no app).
- [ ] A prescription whose prescriber was suspended after issue is blocked for H1/X and needs review for others.

---

## M4 · Backend services — `services/backend` (P1; batches, packs, recalls and dispense by P4)

**Goal:** implement `contracts/openapi.yaml` exactly, be the only component that talks to Sethu and
IPFS, and store no patient health data.

### Build
1. Express + TypeScript app, `zod` validation from shared schemas, error format from `errors.ts`.
2. Postgres schema `db/schema.sql`; Redis for nonces, OTP, rate limits.
3. **Sethu client** (`src/sethu/`): interface in `docs/03` §3, live implementation + `SETHU_MOCK=true` in-memory mock with the same behaviour (revocation honoured, nonce/audience checked).
4. **Auth**: OTP (mock `123456` when `OTP_MOCK=true`), staff login (bcrypt), session tokens (JWT, 12 h), WebAuthn via `@simplewebauthn/server` with passkeys bound to the doctor DID.
5. **Licences (T1, T2)**: regulator issues and revokes practitioner and pharmacy licences; status cache; `practitioner_licence_revoked` alert to hospitals that list the doctor.
6. **Prescriber list**: add only with an active T1 licence; remove.
7. **Prescriptions (T3)**: draft (licence + prescriber-list gate, `rxContentHash` from shared, encrypted draft, 10 min) → approve (verify the passkey assertion against the DID-bound passkey, store `doctor_authorisations`, IPFS PDF, issue from City_Hospital's DID, Prescription QR token stored as `sha256`) → vault outbox. Public `GET /rx-verify/{token}`, `GET /doctor-authorisations/{id}`.
8. **Presentation broker + verification**: requests (with `rxToken` routing to the vault inbox), respond (enforce `disclosure.ts`), Sethu create + verify, MediTrust rules (pharmacy T2 licence, refills, schedule, expiry, doctor passkey, prescriber licence).
9. **Refill counter** with atomic decrement; revoke at zero. **Dispense** writes `dispenses` + audit entry and puts a dispense record in the vault outbox.
10. **Batches (T4)**: Merkle tree + IPFS manifest, batch twin DID as holder, pack verify, sales lookup, scan logging, clone rules (`docs/04` #12), alerts.
11. **Revocation service (docs/11)**: one internal `revoke(credentialId, reasonCode, reasonText, caller)` that refuses unless the caller's org DID is the issuer (`NOT_ISSUER`), checks the reason against `REVOCATION_REASONS`, flips the Sethu bit, writes `revocations` + audit. Recalls, cancels and licence revocations all call it.
12. **Doctor identity**: `GET /doctors/{did}` (status from `getCredentialStatus` if Sethu has it, else the revocation log), live checks with match code and passkey.
13. **Audit chain** + `/audit/verify`; IPFS client with AES-256-GCM helpers.
14. Seed script `npm run seed` → staff users and demo data from `demo/fixtures.json` (in live mode it **reuses** DIDs from `.env`, never creates new ones).

### Do not build
Admin UIs, multi-tenant orgs, email sending, real SMS, bills, stockists, ban lists.

### Depends on
M5 for live Sethu DIDs/schema ids in `.env`; nothing else.

### Done when
- [ ] All endpoints in `openapi.yaml` respond per contract.
- [ ] Full demo runs with `SETHU_MOCK=true` and with live Sethu.
- [ ] No table or log contains diagnosis, names or phone numbers (drafts are encrypted and deleted within 10 minutes).
- [ ] Changing any field after the doctor signed gives `AUTHORISATION_MISMATCH`; `content_hash` matches `rxContentHash` from shared.
- [ ] Revocation path works (or a documented fallback if the sandbox has no revoke endpoint).

---

## M5 · Sethu setup, regulator + manufacturer view, demo — `scripts/`, `apps/regulator` (P2), `demo/`, `docs/` (P5)

**Goal:** the Sethu sandbox is configured correctly once, the regulator and the manufacturer can
drive their own credentials and revocations, and the demo runs without surprises.

### Build
1. **Sethu bootstrap (day one)** — `docs/03` §8: API key, 3 issuer DIDs + holder DIDs, 4 schemas, issuer approvals, seed licences. Record every id in the private `.env.shared`.
2. `scripts/sethu-bootstrap.md` ticked with dates (no secrets).
3. **Regulator view** (`apps/regulator`, every screen labelled **"Demo regulator"**)
   - Doctors tab (T1): issue `PractitionerLicence` to a doctor DID, list with status, revoke with `licence_suspended` / `removed_from_register` / `not_renewed` / `issued_in_error` + text.
   - Pharmacies tab (T2): issue `PharmacyLicence`, list, revoke with `licence_suspended` / `licence_cancelled` + text.
   - Alerts tab: clone alerts and reports on a Leaflet map.
4. **Manufacturer view** (role `manufacturer`, same app)
   - Batches tab (T4): create batch → download the pack QR sheet for printing on demo strips.
   - Recalls tab: revoke own batch with `quality_recall` / `formulation_discontinued` + text + severity.
5. **Demo**: `demo/fixtures.json`, printed pack QR stickers, phone + laptop setup, two rehearsals of `docs/07-demo-script.md`, backup video.
6. **Docs and pitch**: keep docs current, slides (four-triangle diagram), threat model slide, submission form.

### Do not build
A general admin panel, stockists, ban lists, review queues, stock-vs-sales.

### Depends on
M4 endpoints; organisers for approvals.

### Done when
- [ ] All DIDs, schemas and approvals exist in the sandbox and are listed in `.env.shared`.
- [ ] Suspending Dr. B's licence turns his Doctor Identity page red and alerts City Hospital.
- [ ] Recalling PX22 triggers vault alerts (with the reason) and pharmacy blocks.
- [ ] A manufacturer cannot revoke a licence and a hospital cannot revoke a batch (`NOT_ISSUER`).
- [ ] Demo rehearsed twice end to end; backup video recorded.

---

## Integration plan

| Phase | Goal | Exit check |
| --- | --- | --- |
| P0 · Contracts frozen | Everyone agrees on `openapi.yaml`, schemas, shared types | v0.4 tag on `main` |
| P1 · Build on mocks | Apps work against Prism; backend works with `SETHU_MOCK=true` | Each module's own checks pass |
| P2 · Integrate | Apps point at the real backend (mock Sethu) | Demo script steps 1–9 pass on mock Sethu |
| P3 · Go live | Backend on live Sethu with bootstrapped DIDs | Demo passes on live Sethu |
| P4 · Polish | Languages, print sheets, slides, rehearsal | Two clean rehearsals |

A contract change after P0 needs approval from M4 and every module that calls the changed endpoint.
