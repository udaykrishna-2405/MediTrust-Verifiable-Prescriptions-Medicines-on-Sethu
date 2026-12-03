# 07 · Demo script (6 minutes)

**One patient, clinic to recall, with every attack failing live.** Fixtures: [`demo/fixtures.json`](../demo/fixtures.json).

## Worked example: Asha's journey

![Asha's medicine journey on Setu](assets/asha-journey-example.png)

Read the picture with the agreed design: a manufacturer revokes only its own supply authorisation
(`AuthorisedStockist`), never a pharmacy licence (government only, see `docs/11`); revocation reasons
live in MediTrust's revocation log, while Setu holds only the bit; "QST claim" means GST claim.

## Setup

| Device | Runs | Signed in as |
| --- | --- | --- |
| Laptop A (projector) | Regulator view + pharmacy app (split screen) | Regulator, Pharmacist (Pharmacy X) |
| Phone 1 | Patient vault | Asha |
| Phone 2 | Doctor app | Dr. A (City Hospital) |
| Phone 3 (spare) | verify-web via camera | — |

Printed props: two strips with genuine PX22 pack QRs, one strip with a **copied** PX22 QR, one paper prescription printout.

## Script

| # | Time | Action | What the audience sees | Attack shown |
| --- | --- | --- | --- | --- |
| 1 | 0:00 | Asha signs up with phone + OTP | Vault creates her Setu DID | — |
| 2 | 0:30 | Asha scans Dr. A's live QR | Green card: photo, MD (Paediatrics), City Hospital | Fake doctor (step 9) |
| 3 | 1:00 | Dr. A prescribes paracetamol syrup for Asha's child (weight 14.5 kg), signs with fingerprint | Prescription lands in Asha's vault | No wet signature |
| 4 | 1:40 | At Pharmacy X, Asha scans the request QR, sees "Hidden: diagnosis", approves | Pharmacy: all checks green, diagnosis absent | Over-sharing |
| 5 | 2:20 | Pharmacist scans the pack, dispenses | Receipt with batch PX22 in vault | — |
| 6 | 2:50 | Asha scans the pack at home (phone 3) | "Made by PharmaCo · sold to you by Pharmacy X" | — |
| 7 | 3:20 | Someone tries the paper photocopy at the pharmacy; then replays the old presentation | "Used up / revoked"; "Wrong nonce" | Reuse, replay |
| 8 | 3:50 | Counterfeit strip with copied QR scanned | "Already dispensed elsewhere"; pin on regulator map | Counterfeit pack |
| 9 | 4:20 | Sunrise Hospital revokes Dr. B's affiliation (`doctor_suspended`); Dr. B tries to prescribe | "No longer authorised by the hospital" | Suspended doctor |
| 9b | 4:40 | PharmaCo revokes old-formulation batch SR13 (`formulation_discontinued`); pharmacy scans it | Counter blocks sale; SR13 in "Return to manufacturer"; Asha's vault alerts with the reason | Old formulation still in supply |
| 10 | 4:50 | Asha claims reimbursement from her employer | Employer sees amount + GSTIN only | Over-sharing |
| 11 | 5:20 | PharmaCo recalls PX22 | Asha's phone: full-screen recall alert with voice | Slow recalls |
| 12 | 5:50 | Close on the architecture slide | "Patient data stays in the vault" | — |

## Fallbacks

- Sandbox down → switch backend to `SETU_MOCK=true` (one env var, restart) and say so.
- Phone camera fails → paste the QR string (every scanner screen has a "Paste code" button).
- Network down → pre-recorded backup video (M5).
