# Sethu bootstrap checklist (M5, day one)

Follow in order. Record ids in the team's private `.env.shared` (never commit). Tick here with
the date — no secrets in this file.

## 1. Access
- [ ] Request an API key in the console (label `meditrust-backend`) — needs operator approval
- [ ] Confirm base URL and request/response bodies (open question 2)

## 2. DIDs (docs/03 §4) — 3 issuers, 10 active in total
- [ ] Health_Regulator_TN — organization — Issuer (our **seeded mock regulator**; label it "Demo regulator" everywhere)
- [ ] City_Hospital — organization — Issuer
- [ ] PharmaCo — organization — Issuer
- [ ] Pharmacy_X — organization — Holder + verifier (holds its licence; audience for dispense requests)
- [ ] Dr_A — human — Holder (Dr. A's own DID)
- [ ] Dr_B — human — Holder (Dr. B's own DID)
- [ ] (Patients and batch DIDs are created by the app at runtime — budget 4)

Deactivate the old test DIDs ("Tech Club", "Student Asha") only if we need the active slots;
they still count toward the 50 created.

## 3. Schemas (schemas/registry.json) — 4 of 10
- [ ] mt-practitioner-licence-v1 (T1)
- [ ] mt-pharmacy-licence-v1 (T2)
- [ ] mt-rx-v1 (T3)
- [ ] mt-batch-v1 (T4)

## 4. Issuer approvals
- [ ] Health_Regulator_TN → mt-practitioner-licence-v1, mt-pharmacy-licence-v1
- [ ] City_Hospital → mt-rx-v1
- [ ] PharmaCo → mt-batch-v1

## 5. Seed credentials and lists
- [ ] PractitionerLicence → Dr_A, Dr_B (regulator; `register_source = DEMO-SEED`)
- [ ] PharmacyLicence → Pharmacy_X (regulator)
- [ ] Add Dr_A and Dr_B to City Hospital's prescriber list (MediTrust, not Sethu)

## 6. Smoke test (console)
- [ ] Issue a test `mt-rx-v1` to a holder, present with diagnosis hidden, verify with nonce → Pass
- [ ] Verify the same presentation with a different nonce → Fail
- [ ] Present Dr_A's PractitionerLicence (qualification, specialty) with a fresh nonce; verify → Pass (this is the live doctor check)
- [ ] Check whether a credential's revocation status can be read without a presentation (open question 10)
- [ ] Find out how an issuer sets the revocation bit (open question 1) and record it here — the whole revocation model (docs/11) depends on it
