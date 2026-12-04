# 07 · Demo script (4 minutes)

**One patient, from the clinic to a recall, with every attack failing live. Each step lights up one
of the four triangles.** Fixtures: [`demo/fixtures.json`](../demo/fixtures.json).

## Worked example: Asha's journey

![Asha's medicine journey on Sethu](assets/asha-journey-example.png)

The picture was drawn for an earlier design. Read it with the light four-triangle model
([decision 010](decisions/010-light-four-triangles.md)): Dr. A's own DID issues the order (no
hospital in between); the lab and pharmacy give Asha signed records (T3); PharmaCo ships batches only
to licensed pharmacies (T4), and recalls reach Asha through the batch number on her receipt.

## Setup

| Device | Runs | Signed in as |
| --- | --- | --- |
| Laptop (projector) | Regulator + manufacturer tabs, pharmacy app, lab app (tabs) | Regulator, PharmaCo, Pharmacy X, Apex Diagnostics |
| Phone 1 | Patient vault | Asha |
| Phone 2 | Doctor app | Dr. A |
| Phone 3 (spare) | verify-web via camera | — |

Pre-done before the demo (saves quota and time): 5 licences issued; batch PX22 created and dispatched to Pharmacy X.

Props: genuine PX22 pack strips, one strip with a **copied** PX22 QR, a printed order slip, Dr. A's
Doctor Identity QR card.

Say once: "The government regulator is a demo DID we seeded. Four triangles: the government
licenses, the doctor orders, the lab and pharmacy deliver, the manufacturer ships. Everyone verifies
on Sethu, nobody calls anybody."

## Script

| # | Time | Triangle | Action | What the audience sees | Attack shown |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00 | T1 | Asha scans Dr. A's **Doctor Identity QR**, taps **Confirm in person**; Dr. A approves with fingerprint | Amber "Licence valid — compare the photo" → both screens show 4821 → green | Impostor with a copied QR |
| 2 | 0:30 | T2 | Dr. A orders paracetamol for Meera (14.5 kg), **10 tablets, max 5 per visit**, and a CBC test; sees "Signing order 3f9a…", approves | Two orders from **Dr. A's DID** land in Asha's vault | Insider edits the dose after approval → `AUTHORISATION_MISMATCH` |
| 3 | 1:00 | T2 → T3 | Pharmacy X scans the Order QR; Asha sees "Pharmacy X (licensed ✓) will see… Hidden: diagnosis"; approves; 5 tablets given | Checklist all green (Sethu checks + passkey + licence + fills); counter **5 of 10 left**; receipt with batch PX22 in the vault | Pharmacy Y (unlicensed) → refused; photocopy after the second visit → "Used up" |
| 4 | 1:45 | T2 → T3 | Apex Diagnostics scans the CBC order (sees tests only), issues a report; Asha shares it with Dr. A | Signed test report; doctor sees the result, an employer view shows only the amount | Edited PDF → not a credential, fails |
| 5 | 2:20 | T4 | Copied pack QR scanned at the counter | "Already sold elsewhere" + clone alert | Counterfeit |
| 6 | 2:40 | T1 | Regulator **suspends** Dr. B (`under_inquiry`); Dr. B tries to order; then **reinstate** | "Your licence is suspended"; his QR turns amber; reinstated → works again | Suspended doctor |
| 7 | 3:10 | T4 → T3 | PharmaCo **recalls** PX22 (`quality_recall`) | Counter blocks PX22; Asha's phone: full-screen recall alert "PX22 is on your receipt from Pharmacy X" | Slow recalls |
| 8 | 3:40 | — | Close on the four-triangle slide | "Licensed by the government, ordered by the doctor, held by the patient, verified by everyone on Sethu" | — |

## Fallbacks

- Sandbox down or `RATE_LIMITED` → backend `SETHU_MOCK=true` (one env var, restart) and say so.
- Camera fails → paste the QR string ("Paste code" on every scanner screen).
- Passkey prompt fails on the laptop → do steps 1–2 on Phone 2 only (WebAuthn needs HTTPS through the tunnel).
- Network down → pre-recorded backup video (P5).
