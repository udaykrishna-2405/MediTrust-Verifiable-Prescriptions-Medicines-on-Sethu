# 08 · Team modules

**Six apps, one backend, five people. Each brief says what to build, what not to build, what you
depend on, and how we know it is done.** If your work needs something not listed here, open a
"Contract change" issue before building it.

| Person | Modules | Folders |
| --- | --- | --- |
| P1 · Backend lead | Backend core: auth, Sethu client, licences, orders, broker + rules, lifecycle, vault outbox, audit; contract | `services/backend`, `packages/shared`, `contracts/`, `scripts/build-contract.py` |
| P2 · Issuer apps | M1 doctor, M6 lab, M5 regulator + manufacturer tabs; Sethu bootstrap | `apps/doctor`, `apps/lab`, `apps/regulator`, `scripts/sethu-bootstrap.md` |
| P3 · Patient side | M2 vault, M4 verify-web | `apps/vault`, `apps/verify-web` |
| P4 · Pharmacy + medicine | M3 pharmacy app; backend batches, assets, dispatch, packs, clone watch, recalls, dispense + receipt, PII guard | `apps/pharmacy`, `services/backend/src/{batches,fulfilment}` |
| P5 · Presentation + QA | Pitch deck, demo video and props, docs, brand in `packages/ui`, testing every flow | `docs/`, `demo/`, `packages/ui` (brand) |

Shared rules (full list: [`AGENTS.md`](../AGENTS.md)):
- React 19 + Vite + TypeScript with `@meditrust/ui` for apps; Node 20 + Express + TypeScript for the backend.
- Call the backend only through the generated client (`api` in `src/api.ts`), see [docs/13](13-integration.md).
- Import types, QR codecs, disclosure map and errors only from `@meditrust/shared`.
- Four triangles only (decision 010): T1 licences, T2 doctor orders, T3 results & receipts, T4 batches.
- Mobile-first (360 px), large tap targets; no PII in logs, URLs or localStorage.

Each app's routes and the calls each screen makes are listed in its `src/screens/index.ts` and README.

---

## M1 · Doctor app — `apps/doctor` (P2) · :5101

**Goal:** a licensed doctor issues a prescription or test order from their own DID in under 30 s,
approved with a passkey, and proves their licence with the Doctor Identity QR.

**Build:** staff login + passkey enrolment; home with own DID and licence status (suspended →
banner, ordering disabled); New order (scan patient `mt:pat` → Medicine or Test → Review with short
hash → Approve with passkey → Order QR + print slip); History with fill status and cancel;
Patient reports (`report-to-doctor` request); My Doctor QR + live-check approvals.

**Do not build:** hospital admin, prescriber lists, drug-interaction checks.

**Done when:**
- [ ] Order issued from Dr. A's DID appears in the vault; slip QR opens `/o/…` and shows "Approved by Dr. A, passkey ✓".
- [ ] Editing the draft after approval gives `AUTHORISATION_MISMATCH`.
- [ ] Suspended Dr. B sees `LICENCE_INACTIVE` and cannot order.

## M6 · Lab app — `apps/lab` (P2) · :5106

**Goal:** a licensed lab accepts a test order, sees only the tests, and issues a signed report.

**Build:** scan Order QR / show request QR (`run-test`), verified checklist; Issue report (summary,
PDF, amount); Issued reports with withdraw (revoke) and under review (suspend / reinstate).

**Done when:**
- [ ] The lab never sees the diagnosis or medicine fields.
- [ ] The report arrives in the vault; the order then shows as used.

## M2 · Patient vault — `apps/vault` (P3) · :5102

**Goal:** the patient holds orders, reports and receipts and shares only what each verifier needs.

**Build:** OTP login; wallet grouped by type with live status; My ID QR; scan `mt:req`; inbox for
Order-QR requests; consent screen (verifier, licence status, purpose, exact fields; diagnosis never);
alerts (recall matches on receipts); consent log in IndexedDB.

**Done when:**
- [ ] Pharmacy Y (no licence) is refused before anything is shared.
- [ ] Disclosed fields equal `DISCLOSURE[purpose].disclose`.
- [ ] A PX22 recall shows a full-screen alert because a receipt lists PX22.

## M3 · Pharmacy app — `apps/pharmacy` (P4) · :5103

**Goal:** verify a doctor's order without the diagnosis, give only what is left, sell only genuine
stock received from the maker, give a signed receipt.

**Build:** Dispense (scan Order QR → checklist → scan packs → quantity ≤ max per fill and left →
dispense → receipt); Stock (received batches + custody history); Returns.

**Done when:**
- [ ] 10 tablets / max 5: two visits work, the third fails with "Used up" everywhere.
- [ ] A pack from a batch the pharmacy never received fails (`BATCH_NOT_RECEIVED`); a copied pack shows "already sold".

## M4 · verify-web — `apps/verify-web` (P3) · :5105

**Goal:** anyone with a camera checks a pack (`/p/`), an order slip (`/o/`) or a doctor (`/d/`). No login.

**Done when:**
- [ ] `/o/` never shows the drug, tests, diagnosis or patient.
- [ ] `/d/` live check shows the same 4-digit code as the doctor's phone.

## M5 · Regulator + manufacturer — `apps/regulator` (P2) · :5104

**Goal:** the demo regulator licenses everyone (T1) and suspends / reinstates / revokes; the
manufacturer tabs create batches (asset + Merkle), dispatch to licensed pharmacies, recall / hold / release.

**Done when:**
- [ ] Every licence screen says "Demo regulator"; licences carry `DEMO-SEED`.
- [ ] Dispatch to an unlicensed pharmacy is refused; batch history shows created → transferred.
- [ ] A manufacturer cannot touch a licence and the regulator cannot recall a batch (`NOT_ISSUER`).

## Backend — `services/backend` (P1, P4)

**Goal:** implement the contract exactly, be the only Sethu client, store no health data.
Layout, rules table and gates: [services/backend/README.md](../services/backend/README.md).

**Done when:**
- [ ] Every endpoint passes against `SETHU_MOCK=true`, and the demo passes on live Sethu.
- [ ] The fill counter is atomic and revokes at zero; status changes are logged with reasons.
- [ ] Sethu calls go through one rate-limited queue; no key in logs.

## P5 · Presentation + QA

Pitch deck (problem → gap → solution → innovation → demo → architecture), demo video and props,
brand assets in `packages/ui`, runs every "Done when" box before each rehearsal.

---

## Integration plan

| Phase | Goal | Exit check |
| --- | --- | --- |
| 0 · Contract frozen | v0.5 contract, schemas, shared types agreed | v0.5 on `main` |
| 1 · Build on mocks | Apps on the contract mock; backend on `SETHU_MOCK=true` | Each module's own checks pass |
| 2 · Integrate | Apps on the real backend (mock Sethu) | Demo steps 1–8 pass on mock |
| 3 · Go live | Bootstrap done; backend on live Sethu | Demo passes on live Sethu |
| 4 · Polish | Print slips, slides, rehearsal | Two clean rehearsals |

A contract change after phase 0 needs P1 plus every owner whose app calls the changed endpoint.
