# MediTrust

**Verifiable doctors, prescriptions and medicines on Sethu.**

> No wet signature. No fake doctor. No fake prescription. No fake medicine.

MediTrust turns doctor and pharmacy licences, prescriptions and medicine batches into verifiable
credentials on **Sethu** (Sovereign Empowerment and Trust Harbor Utility), the IIT Madras / CyStar
decentralised trust layer. The government licenses doctors and pharmacies, hospitals issue
prescriptions that the doctor approves with a passkey, and manufacturers sign every batch.
Patients keep prescriptions in a vault on their phone and share them without the diagnosis.
Anyone verifies a doctor, a prescription or a pack in seconds, against Sethu, without calling
the issuer.

Built by **Team Sudo Phish** for the internal hackathon of the CyStar IIT Madras Winter School on
Decentralised Trust (December 2026).

> **About Sethu.** Sethu is the DID / verifiable-credential trust registry built by CyStar, IIT
> Madras. It is a **private beta given only to winter-school participants**, reached through a
> shared sandbox API and the Sethu Console. It is **not** the publicly available "Setu" API
> platform, and nothing in this repo uses that product. Sethu is not production-ready: limits and
> endpoints may change, so check [`docs/open-questions.md`](docs/open-questions.md).

---

## Read this first

This repository is the **single source of truth** for what we build. Five people build five
modules in parallel. To avoid building the wrong thing:

1. Read [`docs/01-product-spec.md`](docs/01-product-spec.md) (what and why).
2. Read your module brief in [`docs/08-team-modules.md`](docs/08-team-modules.md) (exactly what you own).
3. Build only against the contracts:
   - Backend HTTP API: [`contracts/openapi.yaml`](contracts/openapi.yaml)
   - Shared TypeScript types: [`packages/shared/src`](packages/shared/src)
   - QR payload formats: [`docs/06-data-models.md`](docs/06-data-models.md#qr-payloads)
   - Sethu credential schemas: [`schemas/`](schemas/)
4. If a contract is wrong or missing something, **change the contract first in a PR**, tag the
   other module owners, then build. Never invent a field or endpoint locally.
5. Until the backend is ready, run a mock server from the contract (see Quick start).

## Documentation map

| Doc | What it covers |
| --- | --- |
| [01 Product spec](docs/01-product-spec.md) | Problem, solution, modules, trust triangles, user flows |
| [02 Architecture](docs/02-architecture.md) | Layers, components, sequence diagrams, storage tiers |
| [03 Sethu integration](docs/03-sethu-integration.md) | Lecture principles, REST flow, DIDs, schemas, quotas, key custody |
| [04 Security](docs/04-security.md) | Security features and threat model |
| [05 API guide](docs/05-api-guide.md) | How the modules talk to the backend, endpoint by endpoint |
| [06 Data models](docs/06-data-models.md) | Postgres tables, vault storage, IPFS objects, QR payloads |
| [07 Demo script](docs/07-demo-script.md) | The 4-minute demo and its fixtures |
| [08 Team modules](docs/08-team-modules.md) | Five module briefs: scope, deliverables, acceptance criteria |
| [09 Conventions](docs/09-conventions.md) | Git workflow, ports, env vars, code style, definition of done |
| [10 Submission text](docs/10-submission.md) | Ready-to-paste text for the project submission form |
| [11 Revocation](docs/11-revocation.md) | Who can revoke what, reason codes, reports, evidence pack |
| [12 UI design system](docs/12-ui-design-system.md) | One look for all five apps: tokens, components, status colours, screen patterns |
| [13 Integration](docs/13-integration.md) | How separately built modules fit: contract, generated client, mock, CI checks |
| [AGENTS.md](AGENTS.md) | Rules for every person and every AI coding tool (Claude Code, Antigravity, Copilot…) |
| [Open questions](docs/open-questions.md) | What we still need to confirm with the organisers |
| [Decisions](docs/decisions/) | Architecture decision records (why we chose what we chose) |

## Four trust triangles, one Sethu ledger

![Four MediTrust trust triangles around the Sethu ledger: issuers write DIDs, schemas and revocation bits; verifiers read them](docs/assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Credential | Who revokes |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Doctor licence | Government (demo regulator) | Doctor (own DID) | Hospital, pharmacy, patient | `PractitionerLicence` | Government |
| T2 | Pharmacy licence | Government (demo regulator) | Pharmacy | Patient vault, before it shares anything | `PharmacyLicence` | Government |
| T3 | Prescription | Hospital (doctor approves with passkey) | Patient | Pharmacy | `Prescription` | Hospital |
| T4 | Medicine batch | Manufacturer | Batch DID (digital twin) | Patient, public, pharmacy | `MedicineBatch` + pack Merkle proof | Manufacturer |

**One rule for issuers: whoever can vouch for the fact issues it.** The government vouches that a
person is a registered doctor and a shop is a licensed pharmacy. The hospital vouches that its
doctor prescribed this, for this patient, today. The manufacturer vouches that it made this batch.
The government's second job is to approve who may issue what on Sethu (issuer approval), so it is
the root of trust, not the signer of everything ([decision 009](docs/decisions/009-four-triangles.md)).

**Only the issuer revokes** ([docs/11](docs/11-revocation.md)). Reasons are logged off-chain; the
revocation bit on Sethu makes every verifier reject the credential at once.

**Three QR codes** carry everything people scan: the doctor's permanent **Doctor Identity QR**
(T1), each prescription's **Prescription QR** (T3), and the **pack QR** on every strip (T4).

For a story-style walkthrough of one patient, see the [worked example in docs/07](docs/07-demo-script.md#worked-example-ashas-journey).

## Architecture at a glance

```mermaid
flowchart TB
  subgraph Clients["Clients · React PWAs"]
    DOC[Doctor app<br/>apps/doctor]
    VAULT[Patient vault<br/>apps/vault]
    PHARM[Pharmacy app<br/>apps/pharmacy]
    REG[Regulator + manufacturer view<br/>apps/regulator]
    PUB[Public verify<br/>apps/verify-web]
  end
  subgraph Backend["MediTrust backend · services/backend"]
    ISS[Issuance<br/>licences, prescriptions, batches] --- VER[Verification]
    VER --- REF[Refill counter]
    REC[Recall and clone watch] --- AUD[Audit log]
    DB[(Postgres + Redis<br/>hashes, counters only)]
  end
  subgraph Sethu["Sethu ledger · Tier 1"]
    DIDS[DIDs + keys]
    SCH[Schemas + issuer approvals]
    REV[Revocation bits]
  end
  IPFS[(IPFS · Tier 2<br/>encrypted PDFs, photos, serial lists)]
  Clients -->|HTTPS, passkeys, presentations| Backend
  Backend -->|Sethu REST API, server-side key| Sethu
  Backend -->|CIDs| IPFS
```

## Repository layout

```
meditrust/
├── AGENTS.md          Rules for every person and AI coding tool (CLAUDE.md points here)
├── apps/              Five React + Vite apps, all scaffolded from one template
│   ├── doctor/        M1  Doctor and hospital app            :5101
│   ├── vault/         M2  Patient vault (PWA)                :5102
│   ├── pharmacy/      M3  Pharmacy counter app               :5103
│   ├── regulator/     M5  Regulator + manufacturer view      :5104
│   └── verify-web/    M3  Public doctor / prescription / pack pages  :5105
├── services/
│   └── backend/       M4  Node.js + Express backend (only thing that talks to Sethu)
├── packages/
│   ├── shared/        Types, zod schemas, generated API client, QR codecs, Merkle, errors
│   └── ui/            Design tokens + components used by every app (one look)
├── contracts/
│   └── openapi.yaml   Backend HTTP contract (everyone builds against this)
├── schemas/           Sethu credential schemas (JSON Schema) + registry
├── scripts/           Sethu bootstrap checklist, API client generator
├── demo/              Demo fixtures (people, drugs, batches)
└── docs/              Everything above
```

## Module ownership

| Person | Owns | Folders |
| --- | --- | --- |
| P1 · Backend lead | Backend core, shared package, contract | `services/backend`, `packages/shared`, `contracts` |
| P2 · Issuer apps | Doctor app, regulator + manufacturer view, Sethu bootstrap | `apps/doctor`, `apps/regulator`, `scripts` |
| P3 · Patient side | Patient vault, public verify pages | `apps/vault`, `apps/verify-web` |
| P4 · Pharmacy + medicine | Pharmacy app, backend batches / packs / recalls / dispense | `apps/pharmacy`, parts of `services/backend` |
| P5 · Presentation + QA | Brand in the UI kit, slides, demo, docs, testing | `packages/ui` (brand), `docs`, `demo` |

Fill in GitHub handles in `.github/CODEOWNERS`.

## Quick start

Requirements: Node.js 20+, Docker, npm 10+.

```bash
git clone <this repo> && cd <repo>
cp .env.example .env                 # Sethu credentials: P1 / P2 only
docker compose up -d                 # Postgres, Redis, IPFS (backend only)
npm install                          # all workspaces
npm run mock:api                     # contract mock on :4000 (frontend work before the backend exists)
npm run dev -w @meditrust/doctor     # or vault, pharmacy, regulator, verify-web
```

Before every pull request: `npm run check:client && npm run typecheck && npm test && npm run build:apps`.

## Status

Contracts v0.4 (four triangles). All five apps are scaffolded from one template with the shared UI
kit and the generated API client; each owner now replaces the placeholder screens and builds against
the mock server. See [`docs/open-questions.md`](docs/open-questions.md) before
touching revocation or IPFS.
