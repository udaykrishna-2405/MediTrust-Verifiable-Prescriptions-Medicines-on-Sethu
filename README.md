# MediTrust

**Verifiable doctors, prescriptions, lab reports and medicines on Sethu.**

> No fake doctor. No forged or reused prescription. No fake report. No fake or recalled medicine.

MediTrust turns health IDs, licences, doctor orders, lab reports, pharmacy receipts and medicine batches into
verifiable credentials on **Sethu**, the IIT Madras / CyStar decentralised trust layer. The
government issues each patient a health ID card and licenses doctors, labs, pharmacies and manufacturers. A doctor issues each prescription
or test order from their own DID after reviewing and approving it. The patient keeps everything
in a phone vault and shares only what each verifier needs: never the diagnosis. Manufacturers ship
signed batches to licensed pharmacies, and a recall reaches the patient through the batch number
on their receipt. Anyone checks a doctor, an order or a pack in seconds, against Sethu, without
calling the issuer.

Built by **Team Sudo Phish** for the internal hackathon of the CyStar IIT Madras Winter School on
Decentralised Trust (December 2026).

> **About Sethu.** Sethu is the DID / verifiable-credential trust registry built by CyStar, IIT
> Madras. It is a **private beta given only to winter-school participants**. It is **not** the
> publicly available "Setu" API platform, and nothing in this repo uses that product. Its API
> details come from the private Sethu Team Guide; sandbox addresses and keys are never committed here.

## For the jury: run it in 3 steps

```bash
npm install
npm run dev:all
```

Then open **http://localhost:5105**. That is the landing page: every portal (Patient, Doctor,
Pharmacy, Labs, Manufacturer, Government) opens from its **Sign in as** buttons. Test accounts
are listed on each sign-in screen (password `Demo@12345`).

**Scanning QR codes with a phone:** keep the phone on the **same Wi-Fi** as the laptop. `dev:all`
prints the laptop's network address (for example `http://192.168.1.20:5105`) and puts it inside
every QR code, so the phone opens the right page. On Windows, allow Node.js on *Private networks*
if the firewall asks. If the printed address is wrong, run `MEDITRUST_HOST=<laptop IP> npm run dev:all`
(PowerShell: `$env:MEDITRUST_HOST="<laptop IP>"; npm run dev:all`).

With the team's `.env` the backend runs live on Sethu with the shared database. Without it, copy `.env.example` to `.env`,
start a local database with `docker compose up -d`, run `npm run db:init -w @meditrust/backend` and `npm run seed -w @meditrust/backend`;
it then runs offline (`SETHU_MOCK=true`).

---

---

## Read this first

This repository is the **single source of truth**. Five people build six apps and a backend in
parallel, with different tools (Claude Code, Antigravity, VS Code). To stay consistent:

1. Read [`docs/01-product-spec.md`](docs/01-product-spec.md) (problem, solution, triangles).
2. Read your brief in [`docs/08-team-modules.md`](docs/08-team-modules.md) and the rules in [`AGENTS.md`](AGENTS.md).
3. Build only against the contracts:
   - Backend HTTP API: [`contracts/openapi.yaml`](contracts/openapi.yaml) (generated with its zod mirror)
   - Shared types, QR codecs, disclosure map: [`packages/shared/src`](packages/shared/src)
   - Sethu credential schemas: [`schemas/`](schemas/)
4. Need a change? **Change the contract first** (`scripts/build-contract.py`, then
   `npm run build:contract`) in a PR, tag the owners, then build. Never invent a field locally.
5. Run the real backend locally on mock Sethu (Quick start) — every flow works without the sandbox.

## The problem in one minute

India's medicine trust chain runs on paper nobody can check at the counter. Forged documents
showed 37 lakh bottles of codeine syrup as "sold"; fake doctors work with rubber stamps of real
doctors' names; one paper prescription can be photocopied for ten pharmacies; a contaminated cough
syrup killed at least 22 children before the recall reached them. Lab reports are PDFs anyone can
edit, and a recall cannot tell a family "the bottle you bought on Tuesday is in this batch".
Details and sources: [docs/01](docs/01-product-spec.md#1-problem).

## Five credentials, one Sethu ledger

![Four MediTrust trust triangles around the Sethu ledger](docs/assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Schema | Who revokes |
| --- | --- | --- | --- | --- | --- | --- |
| T0 | Health ID card | Government (demo regulator), at sign-up | Patient | Doctor, before writing an order | `sudophish-healthid-v1` | Government |
| T1 | Licences | Government (demo regulator) | Doctor, lab, pharmacy, manufacturer (own DIDs) | Patient, and each other (pharmacy ⇄ manufacturer, patient → lab) | `sudophish-licence-v1` | Government (can also suspend) |
| T2 | Doctor order | Doctor's own DID (sealed approval) | Patient | Pharmacy (medicine) or lab (test) | `sudophish-order-v1` | Doctor; auto-revoked when used up |
| T3 | Report, receipt & invoice | Lab (report), pharmacy (receipt with batch nos), manufacturer (GST invoice) | Patient (invoice: pharmacy) | Doctor, insurer, employer | `sudophish-record-v1` | The lab or pharmacy |
| T4 | Medicine batch | Manufacturer | Pharmacy (stock) | Pharmacy counter → patient via receipt | `sudophish-batch-v1` + Sethu asset | Manufacturer (recall / hold) |

**One rule for issuers: whoever can vouch for the fact issues it.** The government vouches that
someone is licensed; the doctor vouches for their own order; the lab for its result; the pharmacy
for its sale; the manufacturer for its batch. The government is the root of trust (licences and
issuer approval), not the signer of everything ([decision 010](docs/decisions/010-light-four-triangles.md)).

**Only the issuer revokes or suspends** ([docs/11](docs/11-revocation.md)). Sethu stores the status;
reasons stay in our log. Every verifier sees the change at once.

**Five QR codes** carry everything people scan: the patient's **My ID QR** (T0, the doctor scans it
to ask for the health ID), the doctor's permanent **Doctor Identity QR** (T1), the **Trusted by
MediTrust** counter QR of a pharmacy, lab or manufacturer (T1), each order's **Order QR** (T2), and
the **pack QR** on every strip (T4).

The design follows the team diagram's numbered checks: government → health ID (2) and licences;
doctor verifies the patient's health ID; order → patient → pharmacy or lab; lab report → patient →
doctor; pharmacy verifies the manufacturer's licence (5) and the manufacturer verifies the pharmacy's
(6) before a dispatch; bills from pharmacy and manufacturer; the patient can check a lab or pharmacy
counter (10). See [decision 011](docs/decisions/011-health-id-invoices-simple-login.md).

## Architecture at a glance

```mermaid
flowchart TB
  subgraph Clients["Six React PWAs (one UI kit, one generated API client)"]
    DOC[Doctor<br/>apps/doctor]
    LAB[Lab<br/>apps/lab]
    VAULT[Patient vault<br/>apps/vault]
    PHARM[Pharmacy<br/>apps/pharmacy]
    REG[Regulator + manufacturer<br/>apps/regulator]
    PUB[Public verify<br/>apps/verify-web]
  end
  subgraph Backend["MediTrust backend · services/backend"]
    API[REST API = contracts/openapi.yaml]
    RULES[Our rules: licences, fill counter,<br/>disclosure, sealed doctor approvals]
    DB[(Postgres: accounts, counters, audit chain,<br/>encrypted files and results)]
  end
  subgraph Sethu["Sethu (private beta) · /v1 API"]
    DIDS[DIDs]
    SCH[5 schemas + issuer approvals]
    CRED[Credentials · status:<br/>active / suspended / revoked]
    AST[Assets: one per batch,<br/>transfer history]
  end
  Clients -->|HTTPS, email + password| API
  API --- RULES --- DB
  Backend -->|Bearer key, server-side only| Sethu
```

## Repository layout

```
meditrust/
├── AGENTS.md          Rules for every person and AI tool (CLAUDE.md and Copilot point here)
├── apps/              Six React + Vite apps from one template
│   ├── doctor/        Doctor: consult (health ID → order), history, live checks   :5101
│   ├── vault/         Patient vault: wallet, My ID QR, share, alerts               :5102
│   ├── pharmacy/      Pharmacy: dispense, stock + invoices, returns, counter QR    :5103
│   ├── regulator/     Regulator (licences, alerts, audit) + manufacturer tabs      :5104
│   ├── verify-web/    Public pack / order / doctor / counter pages, recalls        :5105
│   └── lab/           Lab: test orders → encrypted reports, counter QR             :5106
├── services/backend/  Node.js + Express: the only thing that talks to Sethu
├── packages/
│   ├── shared/        Types, zod schemas, generated client, QR codecs, Merkle, order hash, errors
│   └── ui/            Design tokens + components used by every app
├── contracts/openapi.yaml   Backend HTTP contract (generated)
├── schemas/           The 5 Sethu credential schemas + registry
├── scripts/           build-contract.py, gen-client.mjs, Sethu bootstrap checklist
├── demo/              Demo fixtures
└── docs/              Everything else
```

## Documentation map

| Doc | What it covers |
| --- | --- |
| [01 Product spec](docs/01-product-spec.md) | Problem, gap, solution, innovation, triangles, user flows |
| [02 Architecture](docs/02-architecture.md) | Components, sequence diagrams, where data lives |
| [03 Sethu integration](docs/03-sethu-integration.md) | The real `/v1` API, bootstrap, quotas, key custody |
| [04 Security](docs/04-security.md) | Security features and threat model |
| [05 API guide](docs/05-api-guide.md) | Endpoints by flow |
| [06 Data models](docs/06-data-models.md) | Postgres, vault, QR payloads, order hash |
| [07 Demo script](docs/07-demo-script.md) | The 4-minute demo |
| [08 Team modules](docs/08-team-modules.md) | Who builds what, acceptance criteria |
| [09 Conventions](docs/09-conventions.md) | Git, ports, env, definition of done |
| [10 Submission text](docs/10-submission.md) | Ready-to-paste text |
| [11 Revocation](docs/11-revocation.md) | Revoke / suspend / reinstate: who, when, reasons |
| [12 UI design system](docs/12-ui-design-system.md) | One look for all six apps |
| [13 Integration](docs/13-integration.md) | How separately built modules fit together |
| [14 Supabase](docs/14-supabase.md) | Using Supabase as the hosted Postgres |
| [Open questions](docs/open-questions.md) · [Decisions](docs/decisions/) | What is still open, and why we chose what we chose |

## Module ownership

| Person | Owns | Branch |
| --- | --- | --- |
| Uday · Backend + Sethu | `services/backend`, `packages/shared`, `contracts`, DB, tests, Sethu bootstrap | `feat/backend` |
| P2 · Doctor + lab | `apps/doctor`, `apps/lab`, `SignIn` | `feat/doctor-lab` |
| P3 · Patient side | `apps/vault`, `apps/verify-web`, `Scanner`, verify views | `feat/vault-verify` |
| P4 · Pharmacy + regulator | `apps/pharmacy`, `apps/regulator` (incl. manufacturer) | `feat/pharmacy-regulator` |

## Quick start

Requirements: Node.js 20.12+, npm 10+, Python 3 (contract builder), Postgres 14+ (local, `docker compose up -d`, or Supabase).

```bash
git clone <this repo> && cd <repo>
cp .env.example .env                 # defaults work locally; Sethu key only for live mode (never commit)
docker compose up -d                 # Postgres with meditrust + meditrust_test (or set DATABASE_URL)
npm install
npm run seed -w @meditrust/backend   # demo regulator, doctors, lab, pharmacies, PharmaCo, patients, batches
npm run dev:all                      # backend :4000 + all six apps (mock Sethu by default)
```

Seeded accounts for local development and the hackathon walkthrough (password `Demo@12345`; each sign-in screen also has one-tap buttons for these accounts):

| App | Account |
| --- | --- |
| Doctor :5101 | `dr.a@demo.meditrust` |
| Vault :5102 | `asha@demo.meditrust`, `ravi@demo.meditrust`, or sign up as a new patient |
| Pharmacy :5103 | `counter@pharmacyx.demo` (licensed), `counter@pharmacyy.demo` (not licensed) |
| Regulator :5104 | `regulator@demo.meditrust`, `qa@pharmaco.demo` (manufacturer) |
| Lab :5106 | `desk@apexdiag.demo` |

Before every pull request:
`npm run check:contract && npm run lint:contract && npm run typecheck && npm test && npm run build:apps`.
`npm test` runs the backend's full demo journey (15 steps, mock Sethu, `DATABASE_URL_TEST`).

## Status

Contract **v1.0.0** (51 operations). Backend complete on mock Sethu with a live `/v1` client that follows
the Team Guide (rate-limited, Retry-After, error mapping). All six apps implement every flow in the
diagram. Live-sandbox switch-over: [`scripts/sethu-bootstrap.md`](scripts/sethu-bootstrap.md).
