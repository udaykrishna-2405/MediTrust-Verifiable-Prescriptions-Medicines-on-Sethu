# 009 · Four trust triangles; whoever can vouch for a fact issues it

**Status:** Accepted (contract v0.4.0). Supersedes the 7-triangle design; amends 005, 007 and 008.

## Context

The 7-triangle design (prescription, pharmacy licence, authorised stockist, medicine batch, bill,
doctor affiliation, doctor licence) confused the team about who the issuer is, and was too much to
build in a hackathon. One proposal was to make the government the issuer of everything, since
verification, holder control and tamper-evidence would stay decentralised.

## Decision

1. **One rule for issuers: whoever can vouch for the fact issues it.**
2. **Four triangles:**

   | # | Triangle | Issuer | Holder | Verifier | Credential | Who revokes |
   | --- | --- | --- | --- | --- | --- | --- |
   | T1 | Doctor licence | Government (demo regulator) | Doctor (own DID) | Hospital, pharmacy, patient | `PractitionerLicence` | Government |
   | T2 | Pharmacy licence | Government (demo regulator) | Pharmacy | Patient vault | `PharmacyLicence` | Government |
   | T3 | Prescription | Hospital (doctor approves with passkey) | Patient | Pharmacy | `Prescription` | Hospital |
   | T4 | Medicine batch | Manufacturer | Batch DID | Patient, public, pharmacy | `MedicineBatch` | Manufacturer |

3. **The government is the root of trust, not the signer of everything.** It issues licences and
   approves which DIDs may issue which schema (Sethu issuer approval). It does not issue
   prescriptions or batches, because:
   - it would vouch for facts it never saw;
   - only the issuer can revoke, so recalls and cancellations would wait for a government action;
   - every prescription and diagnosis would pass through a government server;
   - one key leak or outage would affect every credential in the state;
   - a single-issuer system looks like a central database with signatures, which undercuts the
     decentralised-trust pitch.
4. **Dropped:** `DoctorAffiliation` (replaced by the hospital's own prescriber list, not a
   credential), `AuthorisedStockist`, `MedicalBill` and receipts (replaced by a dispense record in
   the vault outbox), insurer / employer / GST claims, the regulator's banned-formulation list and
   review queue, stock-vs-sales, `CareDelegation`.
5. **Doctor approval is passkey-only in v1.** The per-prescription DID proof from decision 008
   becomes a stretch goal (v2); `doctor_authorisations.did_proof` stays in the schema, empty.
6. One hospital (City Hospital) in the demo; both doctors work there.

## Consequences

- Sethu budget: 3 of 5 issuer DIDs (Health_Regulator_TN, City_Hospital, PharmaCo), 10 of 20 active
  DIDs, 4 of 10 schemas.
- About 40% fewer endpoints; three QR codes (Doctor Identity, Prescription, pack); a 4-minute demo.
- Lost: verifiable proof of where a doctor works, manufacturer control over which pharmacy sells
  its brand, privacy-preserving bill claims, a signed receipt as legal evidence. All can return as
  stretch goals without changing the four core triangles.
