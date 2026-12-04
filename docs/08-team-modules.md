# 08 · Team modules

**Six apps, one backend, four people.** Everything below is built (v1.0.0); each owner now owns
hardening, polish and the demo for their part. If your work needs something not listed here, open a
"Contract change" issue before building it.

| Person | Owns | Folders | Branch |
| --- | --- | --- | --- |
| Uday · Backend + Sethu | Backend (auth, Sethu client, every module), DB, contract, tests, Sethu bootstrap | `services/backend`, `packages/shared`, `contracts/`, `scripts/` | `feat/backend` |
| P2 · Doctor + lab | Doctor app, lab app, `SignIn` | `apps/doctor`, `apps/lab`, `packages/ui/src/components/SignIn.tsx` | `feat/doctor-lab` |
| P3 · Patient side | Patient vault, public verify site, `Scanner` and the verify views | `apps/vault`, `apps/verify-web`, `packages/ui/src/components/{Scanner,Verify}.tsx` | `feat/vault-verify` |
| P4 · Pharmacy + regulator | Pharmacy app, regulator + manufacturer app | `apps/pharmacy`, `apps/regulator` | `feat/pharmacy-regulator` |

Shared rules (full list: [`AGENTS.md`](../AGENTS.md)):
- React 19 + Vite + TypeScript with `@meditrust/ui`; Node 20.12+ + Express 5 + TypeScript for the backend.
- Call the backend only through the generated client (`api` in `src/api.ts`), see [docs/13](13-integration.md).
- Import types, QR codecs, disclosure map and errors only from `@meditrust/shared`.
- Five credentials only (decisions 010, 011): T0 health ID, T1 licences, T2 doctor orders, T3 records (report, receipt, invoice), T4 batches.
- Mobile-first (360 px), large tap targets; no PII in logs, URLs or localStorage.

Routes and the calls each screen makes are in each app's README.

---

## Backend — `services/backend` (Uday) · :4000

**Built:** email + password auth; T0 at sign-up; T1 issue / check / suspend / revoke; T2
draft (health ID gate) → doctor approval (sealed) → issue; presentation broker with our rules on top of `/v1/verify`;
dispense with atomic counter, receipt and revoke at zero; lab report with encrypted PDF; batches with
Merkle packs, assets, dispatch (licence check, invoice), stock, returns, recalls, clone watch; vault
inbox and alerts; Doctor QR live checks; reports, alerts, audit chain; mock and live Sethu clients.

**Done when:** `npm test -w @meditrust/backend` passes (15-step journey with attacks) · seed runs on
mock and live · no secret, URL or PII in logs · live client respects 60 rpm and `Retry-After`.

## Doctor app — `apps/doctor` (P2) · :5101

**Built:** email + password sign-in; Home (licence status); Consult (scan My ID QR → verified
health ID → medicine / test order → approve and sign → Order QR, print slip); History (cancel); Patient reports;
My Doctor QR + live checks.
**Done when:** an order is issued in < 30 s after the ID is shared; suspended doctor sees a banner and cannot order.

## Lab app — `apps/lab` (P2) · :5106

**Built:** Test orders (Order QR → `run-test` → report with PDF and bill); Issued (revoke / suspend /
reinstate); Counter QR.
**Done when:** the lab never sees medicine fields or the diagnosis; the patient opens the PDF only if the hash matches.

## Patient vault — `apps/vault` (P3) · :5102

**Built:** sign-up and sign-in; Wallet (health ID card + My ID QR, orders, reports, receipts, live
status); credential detail (Order QR, PDF decrypt); Scan (request, counter, doctor, pack, order);
Requests inbox; consent screen (verifier licence, shared vs hidden, credential choice); Alerts.
**Done when:** nothing is shared without an explicit approve; an unlicensed verifier is refused on screen.

## Public verify — `apps/verify-web` (P3) · :5105

**Built:** scanner home; `/p` pack (result, journey, report); `/o` order; `/d` doctor (amber until
"Confirm in person"); `/t` trusted counter; `/recalls`.
**Done when:** every page works from a phone camera with no login and shows nothing medical.

## Pharmacy app — `apps/pharmacy` (P4) · :5103

**Built:** Dispense (Order QR → `dispense` → pack scans → fill → receipt); Stock (maker licence live,
invoice, journey); Returns; Receipts; Counter QR.
**Done when:** Pharmacy Y is refused before any data is shared; a used-up order and a copied pack fail at the counter.

## Regulator + manufacturer — `apps/regulator` (P4) · :5104

**Built:** regulator — Licences (issue with scan or DID, photo; suspend / reinstate / revoke), Alerts
and audit. Manufacturer — Batches (create, pack labels, dispatch with licence check and invoice,
history), Recalls (hold / release / recall), Invoices.
**Done when:** a recall reaches the pharmacy's returns list and the patient's Alerts in the same minute.
