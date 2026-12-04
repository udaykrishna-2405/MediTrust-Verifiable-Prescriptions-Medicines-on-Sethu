# 010 · Light four triangles: doctor issues orders, labs and receipts join, manufacturer ships to pharmacies

**Status:** Accepted (contract v0.5.0). Supersedes 009; amends 005, 006, 007 and 008.

## Context

The v0.4 design (doctor licence, pharmacy licence, hospital-issued prescription, batch twin DID)
still had two licence schemas, a hospital in the middle of every prescription and a patient step in
the supply chain. The new architecture sketch adds labs and receipts, and links the manufacturer to
the pharmacy directly. The Sethu Team Guide now gives the real API: suspension and reinstatement,
a status endpoint, assets with transfer history, and whole-number claims.

## Decision

1. **Still four triangles, still one rule: whoever can vouch for the fact issues it.**

   | # | Triangle | Issuer | Holder | Verifier | Schema | Who revokes / suspends |
   | --- | --- | --- | --- | --- | --- | --- |
   | T1 | Licences | Government (demo regulator) | Doctor, lab, pharmacy, manufacturer (own DIDs) | Patient and each other | `sudophish-licence-v1` | Government |
   | T2 | Doctor order | **Doctor's own DID** (passkey approves the content hash) | Patient | Pharmacy (medicine) or lab (test) | `sudophish-order-v1` | Doctor (cancel); backend on the doctor's behalf when used up |
   | T3 | Result & receipt | Lab (test report) or pharmacy (receipt with batch numbers) | Patient | Doctor, insurer, employer | `sudophish-record-v1` | The lab or pharmacy |
   | T4 | Medicine batch | Manufacturer | **Pharmacy** (receiving stock) | Pharmacy counter; patients via their receipt | `sudophish-batch-v1` + a Sethu **asset** per batch | Manufacturer |

2. **One licence schema** with `licence_type` (doctor | lab | pharmacy | manufacturer) instead of one
   schema per profession. Fewer schemas (quota: 10) and one regulator screen.
3. **The doctor issues directly.** A licensed doctor is the one vouching for "I ordered this for this
   patient", so their own DID is the issuer. Before issuing, the backend checks the doctor's licence
   status on Sethu and verifies a passkey assertion over the content hash. The hospital prescriber
   list, the hospital issuer DID and the v2 "DID proof" are dropped.
4. **Labs and receipts come back as one schema (T3)** with `record_type`. Receipts carry
   `batch_nos`, which is how a recall reaches the patient without the manufacturer ever touching
   patient data.
5. **The manufacturer links only to the pharmacy.** Each batch is a Sethu asset (metadata hash
   includes the pack Merkle root). On dispatch the asset is transferred to the pharmacy and a batch
   credential is issued to the pharmacy's DID. The batch twin DID is dropped (saves DID quota).
6. **Suspension is used** where the real world is reversible: licence under inquiry, batch on
   quality hold, lab report under review. Revocation stays for permanent outcomes.
7. **Claim types:** Sethu accepts whole numbers up to 2^53 − 1, so counts are numbers. Money stays
   a string. This replaces decision 006.
8. **Schema ids start with `sudophish-`** because ids are unique across the whole chain.
9. **Contract and zod mirror are generated together** by `scripts/build-contract.py`, so they cannot drift.

## Quota fit (team limits)

5 issuer DIDs: `Health_Regulator_TN`, `Dr_A`, `Apex_Diagnostics`, `Pharmacy_X`, `PharmaCo`.
4 schemas of 10. Demo patients are Human DIDs created on first login (a handful). Dr B, a second
pharmacy and other holders are holders only, not issuers.

## Consequences

- Fewer moving parts: 4 schemas, 5 issuers, 6 apps (doctor, lab, vault, pharmacy, regulator +
  manufacturer, verify-web), 48 endpoints.
- A suspended doctor cannot issue new orders at once; existing orders follow the review rule
  (H1/X blocked, others need pharmacist review).
- Recall flow: manufacturer revokes batch credentials → pharmacy counter blocks sale → vault
  matches receipt `batch_nos` and alerts the patient.
- Without a hospital issuer, a doctor's employer is not shown on the order. Acceptable for the
  hackathon; an affiliation credential can return later.
