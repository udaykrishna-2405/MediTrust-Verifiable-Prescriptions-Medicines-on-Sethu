# MediTrust

**Verifiable doctors, prescriptions, lab reports and medicines on Sethu.**

> No fake doctor. No forged or reused prescription. No fake report. No fake or recalled medicine.

MediTrust turns licences, doctor orders, lab reports, pharmacy receipts and medicine batches into
verifiable credentials on **Sethu**, the IIT Madras / CyStar decentralised trust layer. The
government licenses doctors, labs, pharmacies and manufacturers. A doctor issues each prescription
or test order from their own DID after approving it with a passkey. The patient keeps everything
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
5. Until the backend is ready, run the mock server from the contract (Quick start).

## The problem in one minute

India's medicine trust chain runs on paper nobody can check at the counter. Forged documents
showed 37 lakh bottles of codeine syrup as "sold"; fake doctors work with rubber stamps of real
doctors' names; one paper prescription can be photocopied for ten pharmacies; a contaminated cough
syrup killed at least 22 children before the recall reached them. Lab reports are PDFs anyone can
edit, and a recall cannot tell a family "the bottle you bought on Tuesday is in this batch".
Details and sources: [docs/01](docs/01-product-spec.md#1-problem).

## Four trust triangles, one Sethu ledger

![Four MediTrust trust triangles around the Sethu ledger](docs/assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Schema | Who revokes |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Licences | Government (demo regulator) | Doctor, lab, pharmacy, manufacturer (own DIDs) | Patient, and each other | `sudophish-licence-v1` | Government (can also suspend) |
| T2 | Doctor order | Doctor's own DID (passkey approval) | Patient | Pharmacy (medicine) or lab (test) | `sudophish-order-v1` | Doctor; auto-revoked when used up |
| T3 | Result & receipt | Lab (report) or pharmacy (receipt with batch nos) | Patient | Doctor, insurer, employer | `sudophish-record-v1` | The lab or pharmacy |
| T4 | Medicine batch | Manufacturer | Pharmacy (stock) | Pharmacy counter → patient via receipt | `sudophish-batch-v1` + Sethu asset | Manufacturer (recall / hold) |

**One rule for issuers: whoever can vouch for the fact issues it.** The government vouches that
someone is licensed; the doctor vouches for their own order; the lab for its result; the pharmacy
for its sale; the manufacturer for its batch. The government is the root of trust (licences and
issuer approval), not the signer of everything ([decision 010](docs/decisions/010-light-four-triangles.md)).

**Only the issuer revokes or suspends** ([docs/11](docs/11-revocation.md)). Sethu stores the status;
reasons stay in our log. Every verifier sees the change at once.

**Three QR codes** carry everything people scan: the doctor's permanent **Doctor Identity QR**
(T1), each order's **Order QR** on the slip (T2), and the **pack QR** on every strip (T4).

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
    RULES[Our rules: licences, fill counter,<br/>disclosure, passkey binding]
    DB[(Postgres: hashes, counters, logs<br/>no health data)]
  end
  subgraph Sethu["Sethu (private beta) · /v1 API"]
    DIDS[DIDs]
    SCH[4 schemas + issuer approvals]
    CRED[Credentials · status:<br/>active / suspended / revoked]
    AST[Assets: one per batch,<br/>transfer history]
  end
  IPFS[(Encrypted lab PDFs, photos)]
  Clients -->|HTTPS, passkeys| API
  API --- RULES --- DB
  Backend -->|Bearer key, server-side only| Sethu
  Backend --> IPFS
```

## Repository layout

```
meditrust/
├── AGENTS.md          Rules for every person and AI tool (CLAUDE.md and Copilot point here)
├── apps/              Six React + Vite apps from one template
│   ├── doctor/        M1  Doctor: orders, history, Doctor QR          :5101
│   ├── vault/         M2  Patient vault (PWA)                         :5102
│   ├── pharmacy/      M3  Pharmacy counter + stock                    :5103
│   ├── regulator/     M5  Regulator (licences) + manufacturer tabs    :5104
│   ├── verify-web/    M4  Public pack / order / doctor pages          :5105
│   └── lab/           M6  Lab: test orders → reports                  :5106
├── services/backend/  Node.js + Express: the only thing that talks to Sethu
├── packages/
│   ├── shared/        Types, zod schemas, generated client, QR codecs, Merkle, order hash, errors
│   └── ui/            Design tokens + components used by every app
├── contracts/openapi.yaml   Backend HTTP contract (generated)
├── schemas/           The 4 Sethu credential schemas + registry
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
| [Open questions](docs/open-questions.md) · [Decisions](docs/decisions/) | What is still open, and why we chose what we chose |

## Module ownership

| Person | Owns | Folders |
| --- | --- | --- |
| P1 · Backend lead | Backend core, Sethu client, orders, shared package, contract | `services/backend`, `packages/shared`, `contracts`, `scripts/build-contract.py` |
| P2 · Issuer apps | Doctor, lab, regulator + manufacturer apps; Sethu bootstrap | `apps/doctor`, `apps/lab`, `apps/regulator`, `scripts/sethu-bootstrap.md` |
| P3 · Patient side | Patient vault, public verify pages | `apps/vault`, `apps/verify-web` |
| P4 · Pharmacy + medicine | Pharmacy app; backend batches, assets, dispense, recalls, PII guard | `apps/pharmacy`, parts of `services/backend` |
| P5 · Presentation + QA | Slides, demo, docs, UI brand, testing | `docs`, `demo`, `packages/ui` (brand) |

## Quick start

Requirements: Node.js 20+, npm 10+, Python 3 (contract builder), Docker (backend only).

```bash
git clone <this repo> && cd <repo>
cp .env.example .env                 # Sethu key and base URL: P1 / P2 only, from the Team Guide
npm install
npm run mock:api                     # contract mock on :4000 (frontend work before the backend exists)
npm run dev -w @meditrust/doctor     # or lab, vault, pharmacy, regulator, verify-web
```

Before every pull request:
`npm run check:contract && npm run lint:contract && npm run typecheck && npm test && npm run build:apps`.

## Status

Contract **v0.5** (light four triangles, real Sethu `/v1` API). All six apps are scaffolded with the
shared UI kit and the generated client; owners now replace the placeholder screens. Sethu bootstrap
steps: [`scripts/sethu-bootstrap.md`](scripts/sethu-bootstrap.md).
