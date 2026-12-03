# 01 · Product spec

**MediTrust turns every prescription, bill and medicine pack into a verifiable credential on Setu.**
One identity layer answers four questions at the counter: is the doctor real, is the prescription
real and unused, is the medicine genuine and safe, and is this bill true.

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
- **Over-shared bills.** Claiming insurance, reimbursement or GST credit means handing over full
  bills that list every medicine, which can reveal a mental-health, HIV or cancer treatment.
- **QR codes without signatures.** Schedule H2 QR codes (extended June 2026 to vaccines,
  antimicrobials, anti-cancer and narcotic drugs) carry product data but are not signed and
  cannot show a live recall.

Sources are listed at the end of this file.

## 2. Solution

> MediTrust replaces handwritten signatures with cryptographic ones and paper trust with Setu's
> shared ledger. Hospitals and clinics issue prescriptions only for doctors whose licence
> credential is live; patients hold them in a phone vault anchored to their phone number;
> pharmacies verify them without calling the hospital and never see the diagnosis. Every sale
> returns a signed receipt that links the patient to the exact medicine batch, so the patient can
> prove where a medicine came from, claim insurance or GST while hiding what they bought, and be
> warned the moment that batch's revocation bit flips on Setu.

## 3. Modules (product view)

| # | Product module | What it does | Built in |
| --- | --- | --- | --- |
| 1 | Signed prescriptions | The hospital issues the prescription after confirming the doctor's affiliation is active and the doctor confirms with a passkey; the hospital revokes it when used up or cancelled, and it expires on its own | M1 + M4 |
| 2 | Patient vault | Phone-number-anchored DID; prescriptions, bills, receipts on the phone (Tier 3) | M2 |
| 3 | Single-use dispensing | Refill counter per prescription; at zero the issuer flips its revocation bit | M3 + M4 |
| 4 | Verifiable bills and receipts | Bills as credentials; patient discloses only what each verifier needs | M1, M3, M4, M2 |
| 5 | Medicine provenance | Batch digital-twin DID; per-pack serial + Merkle proof; receipt ties pack to buyer | M4 + M3 |
| 6 | Recalls by revocation | Batch credential's revocation bit flips; vaults match receipts and alert | M4 + M2 + M5 |
| 7 | Scan Before You Consult | Patient scans the doctor's live QR; the hospital-issued affiliation proves the doctor is real | M1 + M3 (verify-web) |
| 8 | Regulator view | Pharmacy licences, banned formulations, review queue, clone alerts, purchases vs verified sales | M5 |
| 9 | Manufacturer controls | Authorised-stockist credentials, batch recalls and discontinued formulations, each revocable with a reason | M5 + M4 |
| 10 | Evidence pack | Patient exports tamper-proof proof that a revoked batch was sold after its revocation; one-tap report to the regulator | M2 + M4 |
| Stretch | Caregiver / agent delegation | Scoped delegation credential to collect a refill | Only if time remains |

**Out of scope for the hackathon:** real NMC/drug-controller integration, payments, real
insurance APIs, native mobile apps, SMS fallback, drug-interaction checking, multi-tenant onboarding.

## 4. Trust triangles

![Six MediTrust trust triangles: issuer, holder, verifier and who revokes each credential](assets/trust-triangles.svg)

| # | Triangle | Issuer | Holder | Verifier | Credential | Verifier sees | Stays hidden |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | Prescription | Hospital | Patient | Pharmacy | `Prescription` | Drug, strength, dose, quantity, hospital, prescriber, patient name, age band, weight | Diagnosis |
| T2 | Pharmacy licence | Health Regulator (government) | Pharmacy | Patient vault | `PharmacyLicence` | Pharmacy name, drug licence no., GSTIN | Owner's personal details |
| T3 | Authorised stockist | Manufacturer | Pharmacy | Pharmacy counter check, regulator | `AuthorisedStockist` | Manufacturer, pharmacy, product scope | — |
| T4 | Medicine batch | Manufacturer | Batch digital twin | Pharmacy, patient, public | `MedicineBatch` + Merkle proof | Brand, formulation version, batch, expiry, maker, genuine/cloned | Supply prices, other buyers |
| T5 | Bill / receipt | Hospital or pharmacy | Patient | Insurer, employer, GST claim | `MedicalBill` | Depends on verifier (below) | Everything else |
| T6 | Doctor affiliation | Hospital | Doctor | Patient in the clinic | `DoctorAffiliation` | Photo, name, qualification, council, hospital | Phone, address, DOB, Aadhaar |
| — | Revocation layer | Each issuer revokes only its own credentials ([docs/11](11-revocation.md)) | — | Every verification | Revocation bit + reason log | Valid or revoked, and why | Restricted reasons |

**Why the hospital, not the doctor, is the issuer:** the pharmacy then checks one thing — is this
hospital an approved prescription issuer on Setu? Hospitals already verify doctors' registrations
at hiring, so no second check is needed at the counter. There is no link between the pharmacy and
the doctor: the hospital and the manufacturer are both issuers, and each answers for what it signs.

### One bill, three disclosures (T5)

| Verifier | Sees | Hidden |
| --- | --- | --- |
| Health insurer | items, amount_total, bill_date, diagnosis_code, issuer | patient phone, other bills |
| Employer reimbursement | amount_total, bill_date, issuer, gstin | items, diagnosis_code |
| GST input credit | gstin, gst_amount, bill_no | items, patient_name |

T1 is safe because the vault presents only to a pharmacy with a live T2 licence. At the counter
T1 meets T3 and T4: the pharmacy may sell a manufacturer's pack only with an active stockist
credential from that manufacturer, and only if the batch is not revoked. The T5 receipt carries the
batch numbers and exact sale time: the patient's proof of origin, and their evidence if a revoked
batch was sold.

## 5. Actors (demo cast)

| Actor | Demo identity | Uses |
| --- | --- | --- |
| Health Regulator | Health_Regulator_TN | Regulator view |
| Hospitals | City_Hospital, Sunrise_Hospital | Doctor app (hospital admin) |
| Doctors | Dr. A (City Hospital), Dr. B (Sunrise Hospital) | Doctor app |
| Manufacturer | PharmaCo | Regulator view (manufacturer tab) or seed script |
| Pharmacy | Pharmacy X | Pharmacy app |
| Patients | Asha, Ravi | Patient vault |
| Insurer / employer | Insurer_Demo | Claim verification page (verify-web) |

## 6. User flows

### F0 · Onboard a patient
1. Patient enters phone number and OTP in the vault.
2. Backend creates a Setu DID (type human) and stores only `sha256(phone + pepper)`.
3. Vault keeps profile (name, age, weight) locally; never sent to Setu.

### F1 · Prescribe
1. Doctor logs in; backend confirms the doctor's `DoctorAffiliation` with this hospital is active (not revoked).
2. Doctor picks drug template, dose, quantity; weight is mandatory if patient is under 12.
3. Doctor taps **Sign**, confirms with passkey (WebAuthn).
4. Backend encrypts the printable PDF, uploads to IPFS, issues `Prescription` with the CID.
5. Vault shows the prescription; printout shows "Digitally signed by Dr. A · City Hospital · Verify" + QR.

### F2 · Dispense and receipt
1. Pharmacy app creates a presentation request → shows request QR (verifier DID + nonce).
2. Vault scans it, checks pharmacy licence, shows "Pharmacy X will see: drug, dose, quantity, your name. Hidden: diagnosis."
3. Patient approves → backend creates the presentation on Setu → verifies it → result to pharmacy app.
4. Pharmacist scans each pack (Merkle proof + batch credential checked).
5. Refill counter drops; at zero the backend flips the prescription's revocation bit.
6. Pharmacy X issues a `MedicalBill` receipt (items, batch numbers, amount, GST) to the patient.

### F3 · Claim insurance, reimbursement or GST
1. Insurer/employer page creates a request QR with purpose `claim-insurer`, `claim-employer` or `claim-gst`.
2. Vault previews exactly which fields that purpose receives.
3. Setu verifies; the verifier never receives hidden fields.

### F4 · Check a medicine and its source
1. Anyone scans the pack QR; verify-web opens (no app).
2. Checks Merkle proof, batch credential + revocation bit, scan history.
3. Shows: "Made by PharmaCo · batch PX22 · expires Mar 2028 · sold to you by Pharmacy X on 3 Dec",
   or "Already dispensed elsewhere", or "Recalled · stop use".

### F5 · Recall or discontinued formulation
1. PharmaCo revokes its batch credential with a reason code (`quality_recall`,
   `formulation_discontinued`) and text; the batch DID is deactivated. A government ban instead
   goes on the regulator's signed banned-formulation list (all manufacturers).
2. Vaults pull `/api/recalls` and `/api/banned-formulations`, match their receipts → alert with the public reason.
3. Pharmacy scans of that batch fail immediately; it appears in the pharmacy's "Return to manufacturer" list.

### F7 · Manufacturer revokes a stockist
1. PharmaCo revokes Pharmacy Y's `AuthorisedStockist` credential (`diversion_suspected`, with text).
2. Pharmacy Y can no longer receive or sell PharmaCo products (`unauthorised_seller` at the counter); other brands are unaffected.
3. The regulator gets a `stockist_revoked` alert; PharmaCo can file a report with evidence. Only the
   regulator can revoke Pharmacy Y's government licence.

### F8 · Evidence pack and report
1. A patient's receipt shows a batch that was revoked before the receipt's `issued_at`.
2. The vault builds the evidence pack (receipt credential + batch status + revocation time and reason).
3. One tap sends "Report pharmacy" with the pack to the regulator's review queue; the patient can also
   keep the file for a complaint to the drug controller or a consumer forum.

### F6 · Scan Before You Consult
1. Doctor app shows a QR that refreshes every 30 s.
2. Patient scans → verify-web asks backend for a check → doctor app presents the hospital-issued affiliation bound to that nonce.
3. Green: photo, name, qualification, hospital. Red: "Not verified" + Report.

### Paper fallback
Printed prescription QR links to the encrypted PDF on IPFS with the key after `#`. Works like
cash, but the refill counter and revocation bit still cap the quantity.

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
