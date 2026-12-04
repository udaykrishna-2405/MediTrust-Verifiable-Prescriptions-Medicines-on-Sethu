# 008 · Doctor professional identity and per-prescription authorisation

**Status:** Accepted (contract v0.3.0), amended by [009](009-four-triangles.md): the licence is now T1; `DoctorAffiliation` is replaced by the hospital's prescriber list; the per-prescription DID proof (step 4, bullet 3) moves to stretch v2, so v1 approval is the passkey signature over the content hash.

## Context

`DoctorAffiliation` (T6) proves that a hospital employs a doctor. It does not independently prove
that the doctor is a registered medical professional: the hospital copied the registration number
at hiring and nobody else could check it. Hyderabad's fake doctors ran their own clinics
with stamps bearing real doctors' names. The original concept also asked for the doctor's own decentralised
identity and a digital approval in place of a wet signature. Constraints: 5 issuer DIDs, 20 active
DIDs, 10 schemas; doctor keys are platform-held in v1 (decision 001).

## Decision

1. **Every doctor has their own DID** (type human), never shared or reused.
2. **New triangle T7 — Doctor professional identity.** Issuer: Health Regulator (`Health_Regulator_TN`,
   already an issuer DID). Holder: the doctor's DID. Verifiers: hospital, pharmacy, patient.
   Credential: `PractitionerLicence` (`mt-practitioner-licence-v1`). Revoked only by the regulator
   (`licence_suspended`, `removed_from_register`, `not_renewed`, `issued_in_error`).
   **Hackathon:** the regulator is a seeded mock DID; every licence carries
   `register_source = "DEMO-SEED"` and every screen says "Demo regulator".
3. **`DoctorAffiliation` stays separate (T6)** and now depends on T7: the hospital issues it only
   after verifying a presentation of the same DID's `PractitionerLicence`, and copies name and reg no
   from it. It carries `designation` and `prescribing_rights`; photo, qualification and council moved
   to the licence.
4. **Hospital-only issuance is unchanged.** The doctor **authorises**; the hospital **issues**:
   - The backend builds the prescription, fixes `issued_at` and a random 32-byte salt, and computes
     `content_hash` (`packages/shared/src/rx-hash.ts`).
   - The doctor's **passkey** signs it (WebAuthn challenge = the 32 bytes of `content_hash`). The
     passkey is bound to the doctor's DID.
   - The backend then creates the doctor's **DID proof**: a presentation of the `PractitionerLicence`
     from the doctor's DID with nonce = `content_hash` and audience = the hospital DID, and verifies it.
   - The hospital issues `mt-rx-v1` with `prescriber_did`, `content_hash`, `doctor_authz_id`. The
     assertion and DID proof are stored in `doctor_authorisations` (no patient data) and are public by id.
5. **Two QR workflows, never merged:**
   - **Permanent Doctor Identity QR** (`mt:doc`, `/d/…`): only the doctor's DID. Shows live licence and
     affiliation status. Because a static code can be copied, it also offers "Confirm in person": the
     doctor approves with their passkey and both screens show the same 4-digit match code.
   - **Unique Prescription Verification QR** (`mt:rx`, `/r/…`): a 16-byte random token stored only as
     a hash. Shows authenticity, the doctor's authorisation, prescriber licence status and dispensing
     status — no drug, diagnosis or patient. Pharmacists can also scan it to send a dispense request
     to the patient's vault.
6. **Licence suspended after issue:** H1/X prescriptions from that doctor are blocked at the counter;
   others need a logged pharmacist review (default, open question 13).

## Why a content hash and a salt

The pharmacy sees only the disclosed fields, so it cannot recompute the full hash. It relies on
the hospital's signature over the whole VC (which includes `content_hash`) and checks that the
doctor's passkey and DID proof signed that same value. The patient, hospital or regulator, holding
all claims, can recompute it. The salt (never disclosed to pharmacies) stops anyone from guessing a
hidden diagnosis by hashing candidates.

## Consequences

- Cost on Sethu: one more schema (8 of 10), no new DID, one more issuer approval for the regulator.
- Two calls instead of one to prescribe (draft, then authorise); the doctor sees exactly what they sign.
- v1 honesty: the doctor's DID key is platform-held, so the passkey is the protected key and the DID
  proof only links it to the ledger identity. A compromised backend could create a DID proof, but
  not a valid passkey assertion, and every verifier checks both. v2: doctor-held key or the passkey
  key in the DID document (open question 11).
- Old 30-second doctor session QRs and `/api/doctor-sessions` are removed.
