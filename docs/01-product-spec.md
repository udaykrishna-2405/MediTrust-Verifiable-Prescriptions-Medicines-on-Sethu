# 01 · Product spec

**MediTrust makes doctors, prescriptions and medicines verifiable on Sethu.**
One identity layer answers three questions at the counter: is the doctor real, is the prescription
real and unused, and is the medicine genuine and safe.

## 1. Problem

India's medicine trust chain runs on paper that nobody can check at the counter, and on
documents that reveal far more than the reader needs.

- **Forged sales of controlled drugs.** A UP drug department probe found over a dozen medical
  stores had used forged documents to show more than 37 lakh bottles of codeine syrup (about
  ₹57 crore) as sold.
- **Ghost pharmacies.** Codeine syrup worth crores was routed through firms registered under fake identities.
- **Fake doctors.** Hyderabad's Task Force arrested 11 alleged fake doctors in August 2026 with
  rubber stamps bearing real doctors' names; a Surat gang held 1,200 counterfeit medical degrees.
- **Deadly medicine, slow recalls.** Coldrif cough syrup (2025), contaminated with diethylene
  glycol at 48.6% w/v, was linked by a WHO alert to at least 22 child deaths in Chhindwara.
- **No check at the counter.** A pharmacist cannot tell if a prescription or a doctor's licence is
  real; one paper prescription can be photocopied and used at ten pharmacies; the Schedule H1
  register is a handwritten book.
- **QR codes without signatures.** Schedule H2 QR codes (extended June 2026 to vaccines,
  antimicrobials, anti-cancer and narcotic drugs) carry product data but are not signed and
  cannot show a live recall.

Sources are listed at the end of this file.

## 2. Solution

> MediTrust replaces handwritten signatures with cryptographic ones and paper trust with Sethu's
> shared ledger. The government licenses every doctor (on the doctor's own DID) and every pharmacy.
> The doctor approves each prescription with a passkey, and the hospital issues it only while that
> licence is live. Patients hold prescriptions in a phone vault and share them only with licensed
> pharmacies, without the diagnosis. Manufacturers sign every batch; each pack carries a proof that
> it belongs to that batch, and a recall flips the batch's revocation bit so counters stop the sale
> and patients are warned.

## 3. Modules (product view)

| # | Product module | What it does | Built in |
| --- | --- | --- | --- |
| 1 | Doctor licence + Doctor Identity QR | Government (demo regulator) issues a licence to each doctor's own DID; the permanent QR shows live status; "Confirm in person" needs the doctor's passkey | M5, M1, M3 (verify-web) |
| 2 | Signed prescriptions | Doctor approves the exact content with a passkey; hospital issues it only for licensed doctors on its prescriber list; each prescription gets a Prescription QR; the hospital revokes it when used up or cancelled | M1 + M4 |
| 3 | Patient vault | Phone-number-anchored DID; prescriptions and dispense records on the phone (Tier 3); shares only with licensed pharmacies, never the diagnosis | M2 |
| 4 | Single-use dispensing | Refill counter per prescription; at zero the hospital DID flips its revocation bit | M3 + M4 |
| 5 | Medicine provenance | Batch digital-twin DID; per-pack serial + Merkle proof; clone detection | M4 + M3 |
| 6 | Recalls by revocation | Manufacturer revokes its batch (`quality_recall`, `formulation_discontinued`); counters block, vaults alert | M5 + M4 + M2 |
| 7 | Regulator view | Issue and revoke doctor and pharmacy licences; clone and report alerts | M5 |

**Dropped to keep the build light** ([decision 009](decisions/009-four-triangles.md)): doctor
affiliation credential (replaced by the hospital's own prescriber list), authorised-stockist
credential, bill and receipt credentials (insurer / employer / GST claims), regulator ban list and
review queue, caregiver delegation. Each can return later as a stretch goal.

**Out of scope for the hackathon:** real medical council / drug-controller integration (both
licences come from a seeded mock regulator DID, labelled "Demo regulator"), payments, native
mobile apps, SMS fallback, drug-interaction checking, multi-tenant onboarding.

## 4. Trust triangles

![Four MediTrust trust triangles around the Sethu ledger](assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Credential | Verifier sees | Stays hidden |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | Doctor licence | Government (demo regulator) | Doctor (own DID) | Hospital, pharmacy, patient | `PractitionerLicence` | Name, reg no, council, qualification, specialty, photo, live status | Registration date, phone, address, DOB, Aadhaar |
| T2 | Pharmacy licence | Government (demo regulator) | Pharmacy | Patient vault (before sharing) | `PharmacyLicence` | Pharmacy name, drug licence no., GSTIN | Owner's personal details |
| T3 | Prescription | Hospital (doctor approves with passkey) | Patient | Pharmacy | `Prescription` | Drug, strength, dose, quantity, hospital, prescriber name, reg no and DID, content hash, patient name, age band, weight | Diagnosis, content salt |
| T4 | Medicine batch | Manufacturer | Batch DID (digital twin) | Patient, public, pharmacy | `MedicineBatch` + Merkle proof | Brand, formulation version, batch, expiry, maker, genuine / cloned / recalled | Supply prices, other buyers |

### Who is the issuer? One rule

**Whoever can vouch for the fact issues it.**

| Fact | Who can vouch for it | So the issuer is |
| --- | --- | --- |
| "This person is a registered doctor" | The medical council / government | Government (T1) |
| "This shop is a licensed pharmacy" | The drug controller / government | Government (T2) |
| "Our doctor prescribed this, for this patient, today" | The hospital (and the doctor who approved it) | Hospital (T3) |
| "We made this batch, and these are its packs" | The manufacturer | Manufacturer (T4) |

The government's second role is to **approve who may issue what** on Sethu (issuer approval per
DID and schema). It is the root of trust, not the signer of every credential. If it signed
prescriptions and batches too, it would vouch for facts it never saw, recalls and cancellations
would wait for a government action (only the issuer can revoke), every diagnosis would pass through
a government server, and one key would forge everything.

**Why the hospital, not the doctor, issues the prescription:** pharmacies trust one approved
issuer per hospital instead of every doctor, and the issuer DID budget stays small. The doctor
still has their own DID and licence (T1) and **approves** every prescription with a passkey over
its content hash ([decision 008](decisions/008-doctor-identity-and-authorisation.md)). The hospital
keeps its own **prescriber list** (not a credential): it adds a doctor only after checking their
T1 licence, and removes them when they leave.

**How the triangles meet at the counter:** the vault shares a T3 prescription only with a pharmacy
whose T2 licence is live. The pharmacy checks T3 (hospital signature, doctor's passkey approval,
the prescriber's T1 licence now) and scans each pack against T4 before the sale.

## 5. Actors (demo cast)

| Actor | Demo identity | Uses |
| --- | --- | --- |
| Government (demo regulator) | Health_Regulator_TN — seeded mock; issues doctor and pharmacy licences | Regulator view |
| Hospital | City_Hospital | Doctor app (hospital admin tab) |
| Doctors | Dr. A and Dr. B (both at City Hospital), each with their own DID, licence and passkey | Doctor app |
| Manufacturer | PharmaCo | Regulator view (manufacturer tab) |
| Pharmacy | Pharmacy X | Pharmacy app |
| Patients | Asha, Ravi | Patient vault |
| Public | Anyone with a phone camera | verify-web |

## 6. User flows

### F0 · Onboard a patient
1. Patient enters phone number and OTP in the vault.
2. Backend creates a Sethu DID (type human) and stores only `sha256(phone + pepper)`.
3. Vault keeps profile (name, age, weight) locally; never sent to Sethu.

### F0b · Onboard a doctor
1. Backend creates the doctor's own Sethu DID (type human); the doctor registers a passkey, bound to that DID.
2. Regulator issues a `PractitionerLicence` (T1) to the doctor's DID.
3. Hospital admin adds the doctor's DID to the hospital's prescriber list; the backend refuses
   unless the licence is active.
4. Doctor app shows the doctor's permanent Doctor Identity QR.

### F0c · Onboard a pharmacy
1. Regulator issues a `PharmacyLicence` (T2) to Pharmacy X's DID.

### F1 · Prescribe (doctor approves, hospital issues)
1. Doctor scans the patient's ID QR, picks a drug template, dose and quantity; weight is mandatory under 13.
2. **Review** — backend checks the doctor's licence and the prescriber list, fixes `issued_at` and a
   random salt, and returns the `content_hash`.
3. Doctor sees the summary and "Signing prescription 3f9a…", taps **Approve**; the passkey signs the
   content hash.
4. Backend verifies the passkey signature, stores it as the doctor authorisation, and City Hospital's
   DID issues the `Prescription` (T3) with `prescriber_did`, `content_hash` and `doctor_authz_id`.
5. Vault shows the prescription with its **Prescription QR**; the printout shows "Approved by Dr. A
   (TNMC 104582) · issued by City Hospital" + the same QR.

### F2 · Dispense
1. Pharmacist scans the patient's Prescription QR (the request appears in the patient's vault) or
   shows a request QR for the vault to scan.
2. Vault checks the pharmacy's T2 licence and shows "Pharmacy X will see: drug, dose, quantity, your name. Hidden: diagnosis."
3. Patient approves → backend creates and verifies the presentation on Sethu → checks the doctor's
   passkey approval and the prescriber's T1 licence now → result to the pharmacy app. If the licence
   became inactive after issue: H1/X are blocked; other drugs need a logged pharmacist review.
4. Pharmacist scans each pack (T4 Merkle proof + batch revocation bit).
5. Refill counter drops; at zero the backend flips the prescription's revocation bit.
6. The vault receives a **dispense record** (not a credential): pharmacy, batch numbers, time, and a
   hash that is in the backend's audit chain.

### F3 · Check a medicine
1. Anyone scans the pack QR; verify-web opens (no app).
2. Checks the Merkle proof, the batch credential and its revocation bit, and scan history.
3. Shows "Made by PharmaCo · batch PX22 · expires Mar 2028", or "Already dispensed elsewhere", or
   "Recalled · stop use" with the reason.

### F4 · Recall or discontinued formulation
1. PharmaCo revokes its batch credential with `quality_recall` or `formulation_discontinued` and a text.
2. Vaults pull `/api/recalls`, match their dispense records → full-screen alert with the public reason.
3. Counter scans of that batch fail at once; it appears in the pharmacy's "Return to manufacturer" list.
4. If a patient's dispense record shows the batch was sold after its revocation, the vault builds an
   evidence pack and can report the pharmacy to the regulator.

### F5 · Scan Before You Consult (Doctor Identity QR)
1. The doctor's QR is permanent (clinic door, badge or app). It holds only the doctor's DID.
2. Patient scans → verify-web shows the live licence: name, reg no, council, qualification, photo,
   "Demo regulator" label.
3. A static QR can be copied, so the page says "Compare the photo" and offers **Confirm in person**:
   the doctor approves on their phone with a passkey and both screens show the same 4-digit code.
4. Green: verified now. Amber: licence valid, not yet confirmed in person. Red: suspended, revoked,
   expired or unknown + Report.

### F6 · Verify a prescription (Prescription QR)
1. Anyone holding the prescription scans its QR; verify-web opens `/r/<payload>`.
2. Shows: issued by City Hospital · approved by Dr. A (passkey ✓) · licence active now · dispensing
   status (not dispensed / partly / used up) · valid until.
3. Never shows the drug, dose, diagnosis or patient: those need the patient's consent (F2).

### F7 · Regulator suspends a doctor or a pharmacy
1. Regulator revokes the `PractitionerLicence` (`licence_suspended`): the doctor can no longer
   prescribe, the Doctor Identity QR turns red, and the hospital gets an alert.
2. Regulator revokes a `PharmacyLicence`: vaults refuse to share prescriptions with that pharmacy.

### Paper fallback
The printout carries the Prescription QR and a paper-fallback QR that links to the encrypted PDF
on IPFS with the key after `#`. The refill counter and revocation bit still cap the quantity.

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
