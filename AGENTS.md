# AGENTS.md — rules for every person and every AI coding tool on MediTrust

This file is the single set of rules for anyone writing code in this repo: people in VS Code,
Claude Code (via `CLAUDE.md`), GitHub Copilot (via `.github/copilot-instructions.md`),
Antigravity, Cursor or anything else. If your tool does not load this file automatically, paste it
into the tool's project rules before you start. **Read it fully before generating code.**

## 1. What MediTrust is (one paragraph)

Verifiable doctors, prescriptions, lab reports and medicines on **Sethu**, the private CyStar /
IIT Madras DID / verifiable-credential registry given only to winter-school participants (not the
public "Setu" API platform; do not use or reference that product).
Five credentials (decisions 010 and 011): **T0** health ID (government → patient, verified by the
doctor before every order), **T1** licences (government → doctor / lab / pharmacy /
manufacturer DIDs), **T2** doctor order (the doctor's own DID issues after a passkey approval →
patient → pharmacy or lab), **T3** record: lab report, pharmacy receipt (→ patient → doctor / insurer /
employer) or manufacturer invoice (→ pharmacy), **T4** medicine batch (manufacturer → pharmacy, plus a
Sethu asset per batch). App logins are our own (email + password, then a passkey — every role may "Skip for now" and add
one later from Profile; doctors need one before signing an order) — Sethu does not manage users. Details:
`docs/01-product-spec.md`, `docs/02-architecture.md`. Do not add credentials, triangles or flows
that are not in these docs.

## 2. Sources of truth — never contradict them

| What | File | Who may change it |
| --- | --- | --- |
| Every backend endpoint, request and response | `scripts/build-contract.py` → **generates** `contracts/openapi.yaml` and `packages/shared/src/api.ts` | Contract PR, approved by Uday + affected owners; run `npm run build:contract` |
| Typed API client | `packages/shared/src/client.gen.ts` | **Generated** — `npm run gen:client`, never hand-edited |
| Credential claims | `schemas/*.schema.json`, `packages/shared/src/credentials.ts` | Contract PR |
| Error codes and messages | `packages/shared/src/errors.ts` | Contract PR |
| QR formats | `packages/shared/src/qr.ts` | Contract PR |
| What each verifier may see | `packages/shared/src/disclosure.ts` | Contract PR |
| Colours, fonts, spacing, components | `packages/ui` | Team, Uday reviews |
| Ports, env vars, git workflow | `docs/09-conventions.md` | Team |

If you need something that is not in these files, **stop and open a "Contract change" issue**.
Do not invent an endpoint, field, error code, colour or component locally.

## 3. Hard rules for app code (`apps/*`)

1. **Call the backend only through `api` from `src/api.ts`** (the generated client). Never write
   `fetch('/api/...')` or axios calls, never type responses by hand.
2. **Build every screen from `@meditrust/ui`**: `AppShell`, `Page`, `Card`, `Button`, `TextField`,
   `SelectField`, `StatusBadge`, `ResultBanner`, `CheckList`, `KeyValue`, `QrCode`, `DataTable`,
   `EmptyState`, `ErrorNotice`. See `docs/12-ui-design-system.md`.
3. **No other CSS frameworks or component libraries** (no Tailwind, MUI, Bootstrap, Chakra, shadcn).
   No hard-coded colours, fonts or pixel spacing; use `var(--mt-...)` tokens if you must write CSS,
   in a small `src/*.css` file.
4. **Status colours and words come from `statusInfo()` / `StatusBadge`**: green = verified/active/
   genuine, amber = needs review, red = failed/revoked/recalled/used up. Never pick your own.
5. **QR codes**: build payloads only with `encodeQr` / `verifyWebUrl` from `@meditrust/shared` and
   render with `<QrCode>`. Scan with `<Scanner>` (html5-qrcode inside) and decode with `decodeQr`.
   Show verification results with the shared views (`LicenceCheckView`, `PackResultView`,
   `OrderVerifyView`, `DoctorProfileView`, `VerificationView`).
6. **Errors**: catch `MediTrustApiError`, show `<ErrorNotice error={e} />`. Never show raw JSON.
7. Wrap staff and patient apps in `<SessionGate>`; navigation lives in `src/screens/index.ts`.
8. Mobile-first: everything must work at 360 px wide; tap targets ≥ 48 px (the kit does this).

## 4. Hard rules for backend code (`services/backend`)

1. Implement `contracts/openapi.yaml` exactly; validate bodies with the zod schemas from
   `@meditrust/shared`; return errors as `{ error: { code, message } }` with codes from `errors.ts`.
2. Only the backend talks to Sethu. Files (lab PDFs, photos) are AES-GCM encrypted and stored in
   Postgres; the key travels only inside the patient's credential view. The Sethu key (`sk_sethu_…`) and base URL live in the
   backend `.env` only — never in app code, Git, logs or chat. Respect ~60 requests/min.
3. No readable patient health data in Postgres or logs: drafts, presentation results and files are
   encrypted with `SERVER_SECRET`; emails are stored as peppered hashes; passwords with scrypt.
4. `SETHU_MOCK=true` must behave like live Sethu (status, suspension, nonce, audience, assets).
5. Never create Sethu DIDs, schemas or credentials in loops or tests (quota: 50 DIDs lifetime,
   500 credentials). Tests use the mock. Sandbox data is fictional only.

## 5. Before you open a pull request

```bash
npm run check:contract   # contract, zod mirror and client are regenerated with no diff
npm run lint:contract    # contract is valid
npm run typecheck        # every package and app compiles
npm test                 # shared tests + backend demo journey (needs Postgres, DATABASE_URL_TEST)
npm run build:apps       # every app builds
```

CI runs the same commands; a red CI blocks the merge.

## 6. Ownership (who to ask)

| Person | Owns |
| --- | --- |
| Uday · Backend + Sethu | `services/backend`, `packages/shared`, `contracts/`, scripts, DB, tests, Sethu bootstrap |
| P2 · Doctor + lab | `apps/doctor`, `apps/lab`, `packages/ui` `SignIn` |
| P3 · Patient side | `apps/vault`, `apps/verify-web`, `packages/ui` `Scanner` and verify views |
| P4 · Pharmacy + regulator | `apps/pharmacy`, `apps/regulator` (incl. manufacturer tabs) |

Work only inside your own folders. Touching someone else's folder needs their review.
