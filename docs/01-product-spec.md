# 01 · Product spec

**MediTrust makes doctors, prescriptions, lab reports and medicines verifiable on Sethu.**
One identity layer answers four questions: is this doctor licensed, is this order real and not
used up, is this report really from that lab, and is this medicine genuine and not recalled.

## 1. Problem

India's medicine trust chain runs on paper and PDFs that nobody can check, and on documents that
reveal far more than the reader needs.

- **Forged sales of controlled drugs.** A UP drug department probe found over a dozen medical
  stores had used forged documents to show more than 37 lakh bottles of codeine syrup (about
  ₹57 crore) as sold. Codeine was also routed through firms registered under fake identities.
- **Fake doctors.** Hyderabad's Task Force arrested 11 alleged fake doctors in August 2026 with
  rubber stamps bearing real doctors' names; a Surat gang held 1,200 counterfeit medical degrees.
- **Reused prescriptions.** One paper prescription can be photocopied and used at ten pharmacies;
  the Schedule H1 register is a handwritten book.
- **Editable lab reports.** A report is a PDF or a printout; editing a value takes a minute and
  nobody downstream (doctor, insurer, employer) can tell.
- **Deadly medicine, slow recalls.** Coldrif cough syrup (2025), contaminated with diethylene
  glycol at 48.6% w/v, was linked by a WHO alert to at least 22 child deaths. A recall reaches
  distributors, not the family that bought a bottle on Tuesday.
- **QR codes without signatures.** Schedule H2 QR codes (extended June 2026) carry product data but
  are not signed and cannot show a live recall.

Sources are listed at the end of this file.

## 2. The gap

The facts already exist, each in one silo: the council knows who is a doctor, the doctor knows
what they prescribed, the lab knows the result, the manufacturer knows the batch. What is missing
is a way for the **next person in the chain** to check that fact **at the moment of use**, without
phoning the source, and without seeing everything else. Paper and PDFs give all-or-nothing copies
that cannot be checked, cannot be "used up" and cannot be withdrawn.

## 3. Solution

> Every fact is signed by whoever can vouch for it, held by the person it is about, and checked by
> the next person against Sethu. The government licenses doctors, labs, pharmacies and
> manufacturers. The doctor issues each prescription or test order from their own DID, approved
> from their own signed-in account. The patient keeps orders, reports and receipts in a phone vault and shares only
> what each verifier needs — never the diagnosis. The pharmacy gives only what is left on the
> order; when it reaches zero the order is revoked for everyone. Manufacturers ship signed batches
> to licensed pharmacies, and a recall reaches the patient through the batch number on their receipt.

## 4. What is new (innovation)

1. **A prescription that can be "used up".** A fill counter plus a Sethu revocation turns a
   prescription into a single-use, partially-fillable credential: "10 tablets, max 5 per visit"
   works across any number of pharmacies, and a photocopy is worthless.
2. **The doctor's approval is bound to the exact content.** The doctor approves a salted hash of
   the order; changing one character after approval fails. No stamp, no forgery.
3. **Purpose-based selective disclosure.** One order shows the pharmacy the drug but not the
   diagnosis; one lab report shows the doctor the result, the insurer the bill, the employer only
   the amount (SD-JWT disclosures fixed per purpose in `disclosure.ts`).
4. **Recall that reaches the patient without patient data in the supply chain.** The manufacturer
   only knows pharmacies; the pharmacy's receipt credential carries batch numbers; the patient's
   own vault matches them. Nobody builds a list of who bought what.
5. **Live trust, reversible where life is reversible.** Suspension (licence under inquiry, batch on
   quality hold) and reinstatement, not just permanent revocation.
6. **Batch chain of custody as a Sethu asset**: created by the manufacturer, transferred to the
   pharmacy, with a public history and a Merkle root covering every pack serial.

## 5. Trust triangles

![Four MediTrust trust triangles around the Sethu ledger](assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Verifier sees | Stays hidden |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Licences (`sudophish-licence-v1`) | Government (demo regulator) | Doctor, lab, pharmacy, manufacturer DIDs | Patient, and each other | Name, licence no., authority, type, live status; doctors: qualification, specialty, photo | Personal details not on the licence |
| T2 | Doctor order (`sudophish-order-v1`) | Doctor's own DID | Patient | Pharmacy (medicine) / lab (test) | Drug, strength, dose, quantity — or the tests; patient name, age band; doctor name, reg no; content hash | **Diagnosis**, salt, the other half of the order |
| T3 | Result & receipt (`sudophish-record-v1`) | Lab or pharmacy | Patient | Doctor, insurer, employer | Per purpose: result, items and batch nos, or only the amount | Everything the purpose does not need |
| T4 | Medicine batch (`sudophish-batch-v1` + asset) | Manufacturer | Pharmacy | Pharmacy counter; patient via receipt; public via pack QR | Brand, formulation, batch, expiry, maker, status, custody | Prices, other buyers |

### Who is the issuer? One rule

**Whoever can vouch for the fact issues it.**

| Fact | Who can vouch | Issuer |
| --- | --- | --- |
| "This person / lab / shop / factory is licensed" | The council / drug controller | Government (T1) |
| "I ordered this medicine or test for this patient today" | The doctor | Doctor's DID (T2) |
| "This is the result" / "I sold these packs" | The lab / the pharmacy | Lab or pharmacy (T3) |
| "We made this batch and sent it to you" | The manufacturer | Manufacturer (T4) |

The government's second role is to **approve who may issue what** on Sethu (issuer approval). It is
the root of trust, not the signer of everything: if it signed orders and batches it would vouch for
facts it never saw, every diagnosis would pass through it, recalls would wait on it, and one key
would forge everything ([decision 010](decisions/010-light-four-triangles.md)).

**How the triangles meet:** the vault shares a T2 order only with a verifier whose T1 licence is
live. The pharmacy checks T2 (Sethu signature and status, doctor's sealed approval, doctor's licence now,
fills left) and scans each pack against its T4 stock before the sale; the T3 receipt carries the
batch numbers home.

## 6. Actors (demo cast)

| Actor | Demo identity | App |
| --- | --- | --- |
| Government (demo regulator) | Health_Regulator_TN — our seeded DID, labelled "Demo regulator" | Regulator |
| Doctors | Dr. A (issuer), Dr. B (suspension demo), each with own DID and licence | Doctor |
| Lab | Apex Diagnostics | Lab |
| Pharmacies | Pharmacy X (licensed), Pharmacy Y (not licensed) | Pharmacy |
| Manufacturer | PharmaCo | Regulator (manufacturer tabs) |
| Patients | Asha (and her child Meera), Ravi | Vault |
| Public | Anyone with a phone camera | verify-web |

## 7. User flows

### F0 · Onboarding
1. **Patient:** signs up in the vault with email + password → backend creates a Sethu `Human` DID and the
   demo regulator issues a **health ID card (T0)** to it; the email is stored only as a peppered hash.
2. **Doctor:** own DID (bootstrap); signs in with email + password; regulator issues a doctor licence (T1).
3. **Lab, pharmacy, manufacturer:** organisation DIDs; regulator issues their licences (T1).

### F1 · Doctor issues an order (T2)
1. Doctor scans the patient's **My ID QR**; the vault asks the patient to share their health ID
   (`patient-identity`: age band, year of birth, gender, blood group — never the emergency contact).
   Without a verified health ID the backend refuses the draft (`HEALTH_ID_REQUIRED`). Then the doctor chooses **Medicine** (drug, dose, quantity, max per visit) or
   **Test** (tests, notes). Weight is mandatory under 13.
2. **Review** — backend checks the doctor's licence is `active` on Sethu, fixes `issued_at` and a
   random salt, and returns the content hash ("Signing order 3f9a…").
3. Doctor taps **Approve and sign order**, confirming that exact hash.
4. Backend seals the approval (HMAC) and issues the order **from the doctor's DID** to the patient.
5. Vault shows the order; the slip shows the **Order QR**.

### F2 · Pharmacy dispenses (T2 → T3 receipt)
1. Pharmacist scans the Order QR; the request appears in the patient's vault.
2. Vault checks Pharmacy X's licence and shows "Pharmacy X will see: drug, dose, quantity, your name.
   Hidden: diagnosis." Pharmacy Y (no licence) is refused.
3. Patient approves → backend creates the presentation and verifies it on Sethu → our rules: doctor's
   doctor's sealed approval, doctor's licence now, fills left.
4. Pharmacist scans each pack: Merkle proof + the pharmacy holds this batch's credential + batch active.
5. Counter drops (10 → 5). At 0 the backend revokes the order (`used_up`): any copy fails everywhere.
6. Pharmacy issues a **receipt** (T3) to the patient with items, amounts and `batch_nos`.

### F3 · Lab test (T2 → T3 report)
1. Lab scans the Order QR; the patient shares only the tests (purpose `run-test`).
2. Lab runs the test and issues a **test report** (T3): summary on the credential, full PDF encrypted
   off-chain with the key in the vault. The order closes.
3. At the follow-up the patient shares the report with the doctor (`report-to-doctor`); an insurer
   or employer gets only what its purpose allows.

### F4 · Manufacturer ships a batch (T4)
1. PharmaCo creates batch PX22: pack serials, Merkle root, Sethu **asset** owned by PharmaCo.
2. Dispatch to Pharmacy X: backend checks Pharmacy X's licence, transfers the asset, issues the batch
   credential to Pharmacy X. No patient is involved.

### F5 · Recall or hold
1. PharmaCo recalls PX22 (`quality_recall`) → every PX22 batch credential is revoked (hold = suspend).
2. Counter scans of PX22 fail at once; it appears in Pharmacy X's return list.
3. Asha's vault sees PX22 on her receipt → full-screen alert with the reason.

### F6 · Scan before you consult (Doctor Identity QR)
Permanent QR with the doctor's DID → verify-web shows the live licence and photo. "Confirm in
person" asks the doctor's signed-in app for a fresh licence presentation; both screens show the
same 4-digit code. Green / amber (not yet confirmed) / red (suspended, revoked, unknown) + Report.

### F7 · Verify an order slip (Order QR)
Anyone scans it: issued by Dr. A (approval ✓), licence active now, fill status, valid until. Never the
drug, tests, diagnosis or patient.

### F8 · Regulator suspends a licence
Suspend Dr. B (`under_inquiry`): his new orders are blocked, his QR turns amber/red, earlier H1/X orders
are blocked at the counter, others need pharmacist review. Reinstate restores everything.

## 8. Out of scope

Real council / drug-controller integration (the regulator is our seeded DID, labelled "Demo
regulator"), payments, native apps, SMS fallback, drug-interaction checks, hospital affiliation,
distributor tier, caregiver delegation.

## Sources

- UP codeine syrup on forged documents — https://www.deccanherald.com/india/uttar-pradesh/illegal-cough-syrup-trade-up-police-book-12-medical-store-owners-3807500
- Codeine through fake firms — https://www.thequint.com/fit/who-is-the-cough-syrup-mafia-5-fake-firms-a-up-hub-and-a-bangladesh-nexus
- Hyderabad fake doctors — https://thesouthfirst.com/telangana/how-fake-doctors-ran-hyderabad-clinics-for-years-some-for-26-treating-up-to-100-patients-a-day/
- Surat fake degrees — https://www.oneindia.com/india/gujarat-racket-offering-fake-medical-degrees-busted-class-8-passouts-among-list-of-doctors-14-a-4007761.html
- Coldrif contamination — https://www.outlookindia.com/national/madhya-pradesh-bans-coldrif-syrup-after-14-child-deaths-linked-to-toxic-chemical
- WHO alert — https://www.business-standard.com/health/who-issues-alert-against-3-cough-syrups-linked-to-mp-children-s-deaths-125101401235_1.html
- Schedule H2 expansion — https://theprint.in/health/qr-codes-now-mandatory-on-vaccines-anti-cancer-drugs-as-govt-hopes-to-curb-fake-pharma-market/2969973/
- CDSCO H2 guidance — https://cdsco.gov.in/opencms/export/sites/CDSCO_WEB/Pdf-documents/Guidance-for-Identification-and-Verification-of-Spurious-Drugs.pdf
- Schedule H1 records — https://ntep.in/node/938
- NMR is public — https://www.businesstoday.in/latest/economy/story/unique-id-now-mandatory-for-doctors-all-you-need-to-know-about-the-national-medical-register-381261-2023-05-15
