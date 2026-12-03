# 07 · Demo script (6 minutes)

**One patient, clinic to recall, with every attack failing live.** Fixtures: [`demo/fixtures.json`](../demo/fixtures.json).

## Worked example: Asha's journey

![Asha's medicine journey on Setu](assets/asha-journey-example.png)

Read the picture with the agreed design: a manufacturer revokes only its own supply authorisation
(`AuthorisedStockist`), never a pharmacy licence (government only, see `docs/11`); revocation reasons
live in MediTrust's revocation log, while Setu holds only the bit; "QST claim" means GST claim.
The picture predates decision 008: Dr. A now also holds a regulator `PractitionerLicence` on her
own DID and authorises the prescription with her passkey before City Hospital issues it.

## Setup

| Device | Runs | Signed in as |
| --- | --- | --- |
| Laptop A (projector) | Regulator view + pharmacy app (split screen) | Regulator, Pharmacist (Pharmacy X) |
| Phone 1 | Patient vault | Asha |
| Phone 2 | Doctor app | Dr. A (City Hospital) |
| Phone 3 (spare) | verify-web via camera | — |

Printed props: two strips with genuine PX22 pack QRs, one strip with a **copied** PX22 QR, one paper prescription printout (Prescription QR + paper-fallback QR), Dr. A's printed Doctor Identity QR on a clinic-door card.

Say once at the start: "The health regulator here is a demo DID we seeded; in production it is the medical council's own DID."

## Script

| # | Time | Action | What the audience sees | Attack shown |
| --- | --- | --- | --- | --- |
| 1 | 0:00 | Asha signs up with phone + OTP | Vault creates her Setu DID | — |
| 2 | 0:25 | Asha scans Dr. A's **Doctor Identity QR** on the clinic door | Amber card: photo, reg no, council, MD (Paediatrics), City Hospital, "Demo regulator", "Licence valid — compare the photo" | — |
| 2b | 0:40 | Asha taps **Confirm in person**; Dr. A's phone shows code 4821, she approves with fingerprint | Both screens show 4821 → green "Verified now" | Impostor with a copied QR |
| 3 | 1:00 | Dr. A prescribes paracetamol syrup for Asha's child (weight 14.5 kg), sees "Signing prescription 3f9a…", authorises with fingerprint | City Hospital issues it; it lands in Asha's vault with its **Prescription QR** | No wet signature |
| 4 | 1:35 | At Pharmacy X the pharmacist scans Asha's Prescription QR; Asha's phone pops "Pharmacy X will see… Hidden: diagnosis", she approves | Pharmacy: all checks green incl. "Doctor passkey ✓ · DID proof ✓ · Licence active", diagnosis absent | Over-sharing, forged prescriber |
| 5 | 2:10 | Pharmacist scans the pack, dispenses | Receipt with batch PX22 in vault | — |
| 6 | 2:35 | Asha scans the pack at home (phone 3); then scans her Prescription QR | "Made by PharmaCo · sold to you by Pharmacy X"; "Authentic · authorised by Dr. A · used up (1 fill)" — no drug or diagnosis shown | — |
| 7 | 3:00 | Someone tries the paper photocopy; replays the old presentation; an insider edits the dose of a signed draft from 5 ml to 50 ml | "Used up / revoked"; "Wrong nonce"; "Passkey signature does not match this prescription" | Reuse, replay, tampering |
| 8 | 3:35 | Counterfeit strip with copied QR scanned | "Already dispensed elsewhere"; pin on regulator map | Counterfeit pack |
| 9 | 4:00 | Demo regulator suspends Dr. B's `PractitionerLicence` (`licence_suspended`); Dr. B tries to prescribe; a patient scans his Doctor Identity QR | "Your practitioner licence is suspended"; his page turns red; Sunrise Hospital gets an alert | Suspended doctor |
| 9b | 4:25 | PharmaCo revokes old-formulation batch SR13 (`formulation_discontinued`); pharmacy scans it | Counter blocks sale; SR13 in "Return to manufacturer"; Asha's vault alerts with the reason | Old formulation still in supply |
| 10 | 4:50 | Asha claims reimbursement from her employer | Employer sees amount + GSTIN only | Over-sharing |
| 11 | 5:20 | PharmaCo recalls PX22 | Asha's phone: full-screen recall alert with voice | Slow recalls |
| 12 | 5:50 | Close on the architecture slide | "The doctor authorises, the hospital issues, the patient holds, everyone verifies" | — |

## Fallbacks

- Sandbox down → switch backend to `SETU_MOCK=true` (one env var, restart) and say so.
- Phone camera fails → paste the QR string (every scanner screen has a "Paste code" button).
- Passkey prompt fails on the projector laptop → do steps 2b and 3 on Phone 2 only (WebAuthn needs HTTPS through the tunnel).
- Network down → pre-recorded backup video (M5).
