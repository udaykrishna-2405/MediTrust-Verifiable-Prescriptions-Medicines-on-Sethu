# 07 · Demo script (5 minutes)

**One patient, from the clinic to a recall, with every attack failing live. Each step lights up one
of the numbered checks in the team diagram.** Fixtures: [`demo/fixtures.json`](../demo/fixtures.json).

## Worked example: Asha's journey

![Asha's medicine journey on Sethu](assets/asha-journey-example.png)

The picture was drawn for an earlier design. Read it with v1.0 ([decisions 010](decisions/010-light-four-triangles.md)
and [011](decisions/011-health-id-invoices-simple-login.md)): the government gave Asha a health ID card that Dr. A checks first; Dr. A's own DID issues the order (no
hospital in between); the lab and pharmacy give Asha signed records (T3); PharmaCo ships batches only
to licensed pharmacies (T4), and recalls reach Asha through the batch number on her receipt.

## Setup

| Device | Runs | Signed in as |
| --- | --- | --- |
| Laptop (projector) | Regulator + manufacturer (:5104), pharmacy (:5103), lab (:5106) in tabs | regulator@demo.meditrust, qa@pharmaco.demo, counter@pharmacyx.demo, desk@apexdiag.demo |
| Phone 1 | Patient vault (:5102) | asha@demo.meditrust |
| Phone 2 | Doctor app (:5101) | dr.a@demo.meditrust |
| Phone 3 (spare) | verify-web via camera | — |

Pre-done by `npm run seed` (saves quota and time): 5 licences, Asha's and Ravi's health IDs, batches PT10 / PX22 / SR13 dispatched to Pharmacy X with invoices. All passwords `Demo@12345`.

Props: genuine PX22 pack strips, one strip with a **copied** PX22 QR, a printed order slip, Dr. A's
Doctor Identity QR card.

Say once: "The government regulator is a demo DID we seeded. The government gives the patient a health
ID and licenses everyone else; the doctor orders, the lab and pharmacy deliver, the manufacturer ships.
Everyone verifies on Sethu, nobody calls anybody."

## Script

| # | Time | Check | Action | What the audience sees | Attack shown |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00 | T1 | Asha scans Dr. A's **Doctor Identity QR** in her vault, taps **Confirm in person**; Dr. A approves the match code with fingerprint | Amber "Licence is real — confirm the person" → same 4-digit code on both screens → green | Impostor with a copied QR |
| 2 | 0:30 | T0 (2) | Dr. A opens **Consult**, scans Asha's **My ID QR**; Asha's vault shows "Dr. A (licensed ✓) will see: age band, year of birth, gender, blood group · Hidden: emergency contact"; she approves | Doctor sees the verified health ID | Ordering without a verified ID → `HEALTH_ID_REQUIRED` |
| 3 | 1:00 | T2 | Dr. A orders **Paracetamol 500 mg, 10 tablets, max 5 per visit** and a CBC test; sees "Signing order 3f9a…", taps **Approve and sign order** | Two orders from **Dr. A's DID** land in Asha's vault with Order QRs | Edited order after approval → `AUTHORISATION_MISMATCH` |
| 4 | 1:30 | T2 → T3 | Pharmacy X scans the Order QR; Asha sees "Pharmacy X (licensed ✓) · Hidden: diagnosis"; approves; scans a PT10 pack; dispenses 5 | Checklist all green; **5 of 10 left**; receipt with batch PT10 in the vault | Pharmacy Y (unlicensed) → refused before anything is shared; second visit → "Used up" everywhere |
| 5 | 2:10 | T2 → T3 | Apex scans the CBC order (tests only), uploads the PDF, issues the report; Asha opens it (decrypted on her phone, hash checked) and shares it with Dr. A | Signed report; doctor sees the result; an employer would see only the amount | Edited PDF → hash mismatch |
| 6 | 2:50 | (6) (5) T3 | PharmaCo creates batch **QA01**, prints labels, scans Pharmacy X's **counter QR** → "Trusted by MediTrust"; dispatches 10 at ₹18.00; tries Pharmacy Y | Batch credential + GST invoice land in Pharmacy X's stock, with PharmaCo's licence shown live | Dispatch to Pharmacy Y → `NOT_LICENSED` |
| 7 | 3:20 | T4 | Phone 3 camera on a copied pack QR | "Already sold elsewhere" / "Suspected copy" + regulator alert | Counterfeit |
| 8 | 3:40 | T1 | Regulator **suspends** Dr. B (`under_inquiry`); Dr. B tries to order; **reinstate** | "Your licence is suspended"; his QR turns amber; works again | Suspended doctor |
| 9 | 4:10 | T4 → T3 | PharmaCo **recalls** PT10 (`quality_recall`) | Counter blocks PT10; Asha's Alerts: "PT10 is on your receipt from Pharmacy X"; verify-web /recalls lists it | Slow recalls |
| 10 | 4:40 | (10) | Asha scans Apex's counter QR | "Trusted by MediTrust · Licensed lab" | Fake lab |
| 11 | 4:50 | — | Regulator → **Check audit chain** | "Audit chain intact" | Tampering with the log |

## Fallbacks

- Sandbox down or `RATE_LIMITED` → backend `SETHU_MOCK=true` (one env var, restart) and say so.
- Camera fails → paste the QR string ("Paste code" on every scanner screen).
- Camera fails on a phone → use the paste field under each scanner (the camera needs HTTPS through the tunnel).
- Network down → pre-recorded backup video.
- Fresh state between rehearsals → `npm run seed -w @meditrust/backend -- --reset` (mock mode only).
