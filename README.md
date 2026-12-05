# MediTrust

**Verifiable doctors, prescriptions, lab reports and medicines on Sethu.**

> No fake doctor. No reused prescription. No fake medicine.

MediTrust turns health IDs, licences, prescriptions, lab reports, receipts, invoices and medicine batches into
**verifiable credentials** on **Sethu**, the DID / verifiable-credential trust registry of CyStar, IIT Madras.
Anyone can check a doctor, a prescription, a report or a medicine pack in seconds, against Sethu, without
calling the issuer and without seeing the patient's private data.

Built by **Team Sudo Phish** for the CyStar IIT Madras Winter School on Decentralised Trust (December 2026).

---

## How it works

![MediTrust trust triangles around the Sethu registry](docs/assets/trust-triangles.svg)

Six actors, each with its own portal and its own DID on Sethu:

| Actor | Portal | Issues | Holds | Verifies |
| --- | --- | --- | --- | --- |
| **Government** (health regulator) | Regulator | Health IDs, licences | — | — |
| **Doctor** | Doctor | Prescriptions and test orders | Doctor licence | Patient health ID, lab licence, lab reports |
| **Patient** | Vault | — | Health ID, prescriptions, lab reports, receipts | Doctor and pharmacy licences |
| **Pharmacy** | Pharmacy | Receipts | Pharmacy licence, batch credentials, invoices | Prescriptions, manufacturer licence |
| **Lab** | Lab | Lab reports with an encrypted PDF | Lab licence | Test orders |
| **Manufacturer** | Regulator (manufacturer view) | Batches (Sethu assets), invoices | Manufacturing licence | Pharmacy licence |

Five credential schemas on Sethu:

| Schema | Credential | Issuer → Holder |
| --- | --- | --- |
| `sudophish-healthid-v1` | Health ID card | Government → patient |
| `sudophish-licence-v1` | Licence | Government → doctor / lab / pharmacy / manufacturer |
| `sudophish-order-v1` | Prescription or test order | Doctor → patient |
| `sudophish-record-v1` | Lab report, receipt or invoice | Lab / pharmacy / manufacturer → patient or pharmacy |
| `sudophish-batch-v1` | Medicine batch | Manufacturer → pharmacy |

**Key features**

- **Selective disclosure (SD-JWT).** The patient shares only what each verifier needs: the pharmacy never sees the diagnosis.
- **Prescriptions that cannot be reused.** Quantities are tracked; a used-up prescription is refused at the counter.
- **Live status.** Suspending or revoking a licence, prescription, report or batch takes effect everywhere at once.
- **Printed documents you can check.** Every prescription, lab report, receipt and invoice carries a QR code that opens a public check page.
- **Encrypted lab reports.** PDFs are AES-256-GCM encrypted; only the patient holds the key and chooses which doctor may open it.
- **Supply chain.** Each batch is a Sethu asset; dispatch, recall and hold reach pharmacies and patients.

Database diagram: [docs/database.md](docs/database.md).

---

## Run it on your computer

### 1. Install the prerequisites

| Tool | Version | Download |
| --- | --- | --- |
| **Node.js** | 20 or newer (includes npm) | https://nodejs.org (LTS) |
| **PostgreSQL** | 14 or newer | Either **Docker Desktop** (https://www.docker.com/products/docker-desktop) *or* PostgreSQL itself (https://www.postgresql.org/download) |

Check them in a terminal (PowerShell on Windows, Terminal on macOS / Linux):

```bash
node -v      # v20 or higher
npm -v
docker -v    # only if you use Docker for the database
```

### 2. Unzip and install

Unzip the project, open a terminal **inside the project folder** (the one with this README), then:

```bash
npm install
```

### 3. Create the settings file

Copy the example settings to `.env` (it stays on your computer and is never uploaded):

```bash
# Windows PowerShell
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

The defaults work as they are: local database, and Sethu in **offline mode** (`SETHU_MOCK=true`), which
behaves like the real Sethu (real Ed25519 signatures, SD-JWT, status, assets) without network access or keys.

### 4. Start the database

**Option A — Docker (easiest):**

```bash
docker compose up -d
```

This starts PostgreSQL on port 5432 with user `meditrust`, password `meditrust`, database `meditrust`
(and `meditrust_test` for the automated tests).

**Option B — PostgreSQL installed directly:** open `psql` as the `postgres` user and run:

```sql
CREATE USER meditrust WITH PASSWORD 'meditrust';
CREATE DATABASE meditrust OWNER meditrust;
CREATE DATABASE meditrust_test OWNER meditrust;
```

### 5. Create the tables and load the starting data

```bash
npm run db:init -w @meditrust/backend
npm run seed -w @meditrust/backend
```

The seed creates the regulator, two doctors, a lab, two pharmacies, a manufacturer, two patients,
their health IDs and licences, and three medicine batches already shipped to Pharmacy X.

### 6. Start everything

```bash
npm run dev:all
```

This starts the backend (port 4000) and the six portals (ports 5101–5106). When it prints the addresses, open:

> ### **http://localhost:5105**

That is the landing page. Every portal opens from its **Sign in as** buttons, so there is no need to remember ports.
Stop everything with **Ctrl+C**.

### 7. Sign in

Every account uses the password **`Demo@12345`**. Each sign-in screen also has one-click account buttons.

| Portal | Account | Who |
| --- | --- | --- |
| Patient vault | `asha@demo.meditrust` | Asha (patient) |
| Patient vault | `ravi@demo.meditrust` | Ravi (patient) |
| Doctor | `dr.a@demo.meditrust` | Dr. Anitha Rao (licensed) |
| Doctor | `dr.b@demo.meditrust` | Dr. Bala Krishnan |
| Lab | `desk@apexdiag.demo` | Apex Diagnostics |
| Pharmacy | `counter@pharmacyx.demo` | Pharmacy X (licensed) |
| Pharmacy | `counter@pharmacyy.demo` | Pharmacy Y (no licence) |
| Manufacturer | `qa@pharmaco.demo` | PharmaCo Ltd |
| Government | `regulator@demo.meditrust` | TN Health Regulator |

New patients can also create their own account in the patient vault.

### Scanning QR codes with a phone

Keep the phone on the **same Wi-Fi** as the computer. `npm run dev:all` prints the computer's network address
(for example `http://192.168.1.20:5105`) and puts it inside every QR code, so the phone opens the right page.

- **Windows:** if the firewall asks about Node.js, click **Allow** for *Private networks*.
- **Wrong address printed?** Find your IPv4 address (`ipconfig` on Windows, `ifconfig` / `ip a` elsewhere) and run
  `MEDITRUST_HOST=<that IP> npm run dev:all` (PowerShell: `$env:MEDITRUST_HOST="<that IP>"; npm run dev:all`).
- **Public or college Wi-Fi** often blocks devices from reaching each other: use the phone's hotspot instead.

---

## A two-minute walkthrough

1. **Doctor** (`dr.a@…`): *New consultation* → scan or paste Asha's health ID QR (from her vault) → Asha approves in
   her vault → write a prescription → it appears in Asha's vault. *Check a lab* verifies a lab's licence.
2. **Pharmacy** (`counter@pharmacyx.demo`): *Dispense* → paste the prescription QR → Asha approves → give medicine →
   a signed receipt reaches Asha. Dispense the rest and the prescription shows **used up**.
3. **Lab** (`desk@apexdiag.demo`): run a test order and issue a report with a PDF. Asha opens it; the doctor asks
   for it in *Patient reports* and opens it once she approves.
4. **Manufacturer** (`qa@pharmaco.demo`): create a batch, dispatch it to Pharmacy X (batch credential + invoice),
   view its Sethu *History*, recall it.
5. **Government** (`regulator@…`): add a licence (single or Excel bulk), suspend Dr. B and see his new orders blocked, reinstate.
6. **Anyone** (`http://localhost:5105/check`): paste or scan any MediTrust QR to check it.

---

## Live Sethu (optional, team members only)

The project runs completely in offline mode. To run against the live Sethu registry, the team sets these in `.env`
(values come from the private Sethu Team Guide and the team's console; they are **never** committed):

```
SETHU_MOCK=false
SETHU_API_BASE=...
SETHU_API_KEY=...
DID_REGULATOR=...  DID_DR_A=...  DID_DR_B=...  DID_LAB=...
DID_PHARMACY_X=...  DID_PHARMACY_Y=...  DID_PHARMACO=...
```

then checks the setup and loads live data:

```bash
npm run go-live -w @meditrust/backend            # checks DIDs, schemas, issuer rights; changes nothing
npm run go-live -w @meditrust/backend -- --yes   # wipes local data and seeds live credentials
```

`http://localhost:4000/api/health` shows `"sethuMode":"live"` or `"mock"`.

---

## Project structure

```
apps/
  doctor/       Doctor portal: health-ID check, prescriptions and test orders, patient reports, check a lab
  vault/        Patient vault: wallet, share requests, scan, alerts
  pharmacy/     Pharmacy: dispense, stock, receipts, counter QR
  lab/          Lab: test orders, reports with encrypted PDF, bills
  regulator/    Government (licences, alerts) and manufacturer (batches, dispatch, recalls, invoices)
  verify-web/   Public landing page and QR check pages (no sign-in)
services/
  backend/      Express API, Postgres, Sethu client (live and offline), tests
packages/
  shared/       API types and client (generated from the contract), QR formats, disclosure rules
  ui/           Shared React components and design tokens for all six portals
contracts/      OpenAPI contract (generated by scripts/build-contract.py)
schemas/        The five credential schemas registered on Sethu
demo/           Seed data (fictional people and organisations)
docs/           Trust-triangle diagram and database diagram
scripts/        dev:all launcher, contract and client generators
```

**Stack:** TypeScript, React 19 + Vite, Express 5, PostgreSQL, zod, SD-JWT verifiable credentials, Ed25519,
AES-256-GCM, Sethu DID / VC registry.

---

## Checks

```bash
npm run typecheck     # every package and app compiles
npm test              # unit tests and the full backend journey (needs the meditrust_test database)
npm run build:apps    # production build of all six portals
npm audit             # dependency vulnerabilities (0 at the time of submission)
```

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Ports already in use` when starting | MediTrust is still running in another terminal. Close it, or run the command `dev:all` prints. |
| `ECONNREFUSED 127.0.0.1:5432` | The database is not running: `docker compose up -d` (or start PostgreSQL). |
| `relation "accounts" does not exist` | Run `npm run db:init -w @meditrust/backend` then `npm run seed -w @meditrust/backend`. |
| Sign-in says wrong password | Run the seed (step 5). Password is `Demo@12345`. |
| Phone cannot open a QR | Same Wi-Fi as the computer, allow Node.js in the firewall, or set `MEDITRUST_HOST` (see above). |
| Start over with fresh data | `npm run seed -w @meditrust/backend -- --reset` (offline mode only). |

---

## Security notes

- Secrets live only in `.env`, which is git-ignored; `.env.example` contains placeholders only.
- Only the backend talks to Sethu; the Sethu API key never reaches a browser.
- Passwords are scrypt-hashed, emails are peppered hashes, names and lab PDFs are encrypted at rest.
- Credentials on Sethu carry no readable personal data beyond what each schema discloses selectively.
