# MediTrust

**A Setu trust bridge for prescriptions, bills and medicines.**

> No wet signature. No fake doctor. No fake prescription. No fake medicine. No over-shared bill.

MediTrust turns every prescription, bill and medicine pack into a verifiable credential on
**Setu** (Sovereign Empowerment and Trust Harbor Utility), the IIT Madras / CyStar decentralised
trust layer. Every doctor has their own DID and a licence credential from the health regulator, and
authorises each prescription with a passkey; the hospital issues it. Patients keep their credentials in a vault on their phone. Pharmacies, insurers and
the public verify them in seconds, without calling the hospital and without seeing more than they need.

Built by **Team Sudo Phish** for the internal hackathon of the CyStar IIT Madras Winter School on
Decentralised Trust (December 2026). The sandbox console spells the platform "Sethu"; these docs
use "Setu", as the lecture does.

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
   - Setu credential schemas: [`schemas/`](schemas/)
4. If a contract is wrong or missing something, **change the contract first in a PR**, tag the
   other module owners, then build. Never invent a field or endpoint locally.
5. Until the backend is ready, run a mock server from the contract (see Quick start).

## Documentation map

| Doc | What it covers |
| --- | --- |
| [01 Product spec](docs/01-product-spec.md) | Problem, solution, modules, trust triangles, user flows |
| [02 Architecture](docs/02-architecture.md) | Layers, components, sequence diagrams, storage tiers |
| [03 Setu integration](docs/03-setu-integration.md) | Lecture principles, REST flow, DIDs, schemas, quotas, key custody |
| [04 Security](docs/04-security.md) | Security features and threat model |
| [05 API guide](docs/05-api-guide.md) | How the modules talk to the backend, endpoint by endpoint |
| [06 Data models](docs/06-data-models.md) | Postgres tables, vault storage, IPFS objects, QR payloads |
| [07 Demo script](docs/07-demo-script.md) | The 6-minute demo and its fixtures |
| [08 Team modules](docs/08-team-modules.md) | Five module briefs: scope, deliverables, acceptance criteria |
| [09 Conventions](docs/09-conventions.md) | Git workflow, ports, env vars, code style, definition of done |
| [10 Submission text](docs/10-submission.md) | Ready-to-paste text for the project submission form |
| [11 Revocation](docs/11-revocation.md) | Who can revoke what, reason codes, reports, evidence pack |
| [Open questions](docs/open-questions.md) | What we still need to confirm with the organisers |
| [Decisions](docs/decisions/) | Architecture decision records (why we chose what we chose) |

## The seven trust triangles

![Seven MediTrust trust triangles: issuer, holder, verifier and who revokes each credential](docs/assets/trust-triangles.svg)

| # | Issuer | Holder | Verifier | Credential |
| --- | --- | --- | --- | --- |
| T1 | Hospital (doctor authorises: passkey + DID proof over the content hash) | Patient | Pharmacy | `Prescription` (time-bound; hospital revokes; unique Prescription Verification QR) |
| T2 | Health Regulator (government) | Pharmacy | Patient vault, before it shares anything | `PharmacyLicence` |
| T3 | Manufacturer | Pharmacy | Pharmacy counter, regulator | `AuthorisedStockist` |
| T4 | Manufacturer | Batch digital twin | Pharmacy, patient, public | `MedicineBatch` + pack Merkle proof |
| T5 | Hospital or pharmacy | Patient | Insurer, employer, GST claim | `MedicalBill` |
| T6 | Hospital | Doctor (own DID) | Patient, pharmacy | `DoctorAffiliation` (where the doctor works, prescribing rights) |
| T7 | Health Regulator (demo: seeded mock regulator DID) | Doctor (own DID) | Hospital, pharmacy, patient | `PractitionerLicence` (registered doctor; permanent Doctor Identity QR) |

**Every issuer can revoke only what it issued** ([docs/11](docs/11-revocation.md)): the government
revokes pharmacy and practitioner licences, hospitals revoke prescriptions and doctor affiliations, manufacturers
revoke batches and stockist authorisations, pharmacies revoke receipts. Reasons are logged
off-chain; the revocation bit on Setu makes every verifier reject the credential at once.

For a story-style walkthrough of one patient, see the [worked example in docs/07](docs/07-demo-script.md#worked-example-ashas-journey).

## Architecture at a glance

```mermaid
flowchart TB
  subgraph Clients["Clients · React PWAs"]
    DOC[Doctor app<br/>apps/doctor]
    VAULT[Patient vault<br/>apps/vault]
    PHARM[Pharmacy app<br/>apps/pharmacy]
    REG[Regulator view<br/>apps/regulator]
    PUB[Public verify<br/>apps/verify-web]
  end
  subgraph Backend["MediTrust backend · services/backend"]
    ISS[Issuance] --- VER[Verification]
    VER --- REF[Refill counter]
    BILL[Bills and receipts] --- REC[Recall and clone watch]
    REC --- AUD[Audit log]
    DB[(Postgres + Redis<br/>hashes, counters only)]
  end
  subgraph Setu["Setu ledger · Tier 1"]
    DIDS[DIDs + keys]
    SCH[Schemas + issuer approvals]
    REV[Revocation bits]
  end
  IPFS[(IPFS · Tier 2<br/>encrypted PDFs, photos, serial lists)]
  Clients -->|HTTPS, passkeys, presentations| Backend
  Backend -->|Setu REST API, server-side key| Setu
  Backend -->|CIDs| IPFS
```

## Repository layout

```
meditrust/
├── apps/
│   ├── doctor/        M1  Doctor and hospital app
│   ├── vault/         M2  Patient vault (PWA)
│   ├── pharmacy/      M3  Pharmacy counter app
│   ├── verify-web/    M3  Public "scan this medicine / doctor / prescription" pages
│   └── regulator/     M5  Regulator view
├── services/
│   └── backend/       M4  Node.js + Express backend (only thing that talks to Setu)
├── packages/
│   └── shared/        Shared TypeScript types and QR payload codecs (everyone)
├── contracts/
│   └── openapi.yaml   Backend HTTP contract (everyone builds against this)
├── schemas/           Setu credential schemas (JSON Schema) + registry
├── scripts/           Setu bootstrap script plan (M5)
├── demo/              Demo fixtures (people, drugs, batches)
└── docs/              Everything above
```

## Module ownership

| Module | Folder | Owner |
| --- | --- | --- |
| M1 Doctor and hospital app | `apps/doctor` | Person 1 (fill in GitHub handle) |
| M2 Patient vault | `apps/vault` | Person 2 |
| M3 Pharmacy app + public verify | `apps/pharmacy`, `apps/verify-web` | Person 3 |
| M4 Backend services | `services/backend` | Person 4 |
| M5 Setu setup, regulator view, demo | `scripts`, `apps/regulator`, `demo`, `docs` | Person 5 |

Update `.github/CODEOWNERS` with real GitHub handles once everyone has joined the repo.

## Quick start

Requirements: Node.js 20+, Docker, npm 10+.

```bash
git clone <this repo>
cd meditrust
cp .env.example .env          # fill in Setu credentials (M4 / M5 only)
docker compose up -d          # Postgres, Redis, IPFS (Kubo)
npm install                   # installs workspaces

# Frontend owners: build against a mock backend generated from the contract
npx @stoplight/prism-cli mock contracts/openapi.yaml --port 4000
```

Each app's README says how to start it once it is scaffolded. Ports are fixed in
[`docs/09-conventions.md`](docs/09-conventions.md).

## Status

Planning complete; contracts v0.1 drafted. Next step: each owner scaffolds their module and
builds against the mock server. See [`docs/open-questions.md`](docs/open-questions.md) before
touching revocation or IPFS.
