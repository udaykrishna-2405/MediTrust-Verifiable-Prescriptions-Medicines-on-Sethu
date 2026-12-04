# 07 · Demo script (4 minutes)

**One patient, clinic to recall, with every attack failing live. Every step maps to one of the four
triangles.** Fixtures: [`demo/fixtures.json`](../demo/fixtures.json).

## Worked example: Asha's journey

![Asha's medicine journey on Sethu](assets/asha-journey-example.png)

The picture was drawn for an earlier, larger design. Read it with the four-triangle model
([decision 009](decisions/009-four-triangles.md)):
- Dr. A holds a government `PractitionerLicence` (T1) on her own DID and approves the prescription
  with her passkey; City Hospital issues it (T3).
- There is no stockist credential, bill or GST claim any more; the pharmacy shows its government
  licence (T2) and Asha gets a dispense record, not a receipt credential.
- A manufacturer revokes only its own batch (T4); only the government revokes licences. Reasons
  live in MediTrust's revocation log; Sethu holds only the bit.

## Setup

| Device | Runs | Signed in as |
| --- | --- | --- |
| Laptop A (projector) | Regulator + manufacturer view and pharmacy app (split screen) | Regulator, PharmaCo, Pharmacist (Pharmacy X) |
| Phone 1 | Patient vault | Asha |
| Phone 2 | Doctor app | Dr. A (City Hospital) |
| Phone 3 (spare) | verify-web via camera | — |

Printed props: two strips with genuine PX22 pack QRs, one strip with a **copied** PX22 QR, a paper
prescription printout (Prescription QR + paper-fallback QR), Dr. A's Doctor Identity QR on a
clinic-door card.

Say once at the start: "The government regulator here is a demo DID we seeded; in production it is
the regulator's own DID. Four triangles: the government licenses doctors and pharmacies, the
hospital issues prescriptions, the manufacturer issues batches."

## Script

| # | Time | Triangle | Action | What the audience sees | Attack shown |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00 | — | Asha signs up with phone + OTP | Vault creates her Sethu DID | — |
| 2 | 0:15 | T1 | Asha scans Dr. A's **Doctor Identity QR**, taps **Confirm in person**; Dr. A approves with fingerprint | Amber "Licence valid — compare the photo", then both screens show 4821 → green "Verified now", "Demo regulator" label | Impostor with a copied QR |
| 3 | 0:45 | T3 | Dr. A prescribes paracetamol syrup for Asha's child (14.5 kg), sees "Signing prescription 3f9a…", approves with fingerprint | City Hospital issues it; it lands in Asha's vault with its **Prescription QR** | No wet signature |
| 4 | 1:15 | T2 + T3 | Pharmacist scans Asha's Prescription QR; Asha's phone shows "Pharmacy X (licensed ✓) will see… Hidden: diagnosis"; she approves | All checks green incl. "Doctor passkey ✓ · Licence active"; no diagnosis | Ghost pharmacy, over-sharing |
| 5 | 1:45 | T4 | Pharmacist scans the pack, dispenses | Dispense record with batch PX22 in Asha's vault | — |
| 6 | 2:05 | T3 + T4 | Someone reuses the paper photocopy; replays the old presentation; an insider edits the dose of a signed draft; a counterfeit strip with a copied QR is scanned | "Used up"; "Wrong nonce"; "Passkey signature does not match"; "Already dispensed elsewhere" + pin on map | Reuse, replay, tampering, counterfeit |
| 7 | 2:45 | T1 | Demo regulator suspends Dr. B's licence; Dr. B tries to prescribe; a patient scans his QR | "Your licence is suspended"; his page turns red; City Hospital gets an alert | Suspended doctor |
| 8 | 3:15 | T4 | PharmaCo recalls PX22 (`quality_recall`) | Counter blocks PX22; Asha's phone: full-screen recall alert with the reason | Slow recalls |
| 9 | 3:45 | — | Close on the four-triangle slide | "Government licenses, hospital issues, manufacturer signs, patient holds, everyone verifies on Sethu" | — |

## Fallbacks

- Sandbox down → switch backend to `SETHU_MOCK=true` (one env var, restart) and say so.
- Phone camera fails → paste the QR string (every scanner screen has a "Paste code" button).
- Passkey prompt fails on the projector laptop → do steps 2 and 3 on Phone 2 only (WebAuthn needs HTTPS through the tunnel).
- Network down → pre-recorded backup video (M5).
