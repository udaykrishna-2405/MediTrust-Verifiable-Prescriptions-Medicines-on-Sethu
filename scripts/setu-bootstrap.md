# Setu bootstrap checklist (M5, day one)

Follow in order. Record ids in the team's private `.env.shared` (never commit). Tick here with
the date — no secrets in this file.

## 1. Access
- [ ] Request an API key in the console (label `meditrust-backend`) — needs operator approval
- [ ] Confirm base URL and request/response bodies (open question 2)

## 2. DIDs (docs/03 §4)
- [ ] Health_Regulator_TN — organization — Issuer
- [ ] City_Hospital — organization — Issuer
- [ ] Dr_B_Clinic — human — Issuer
- [ ] PharmaCo — organization — Issuer
- [ ] Pharmacy_X — organization — Issuer
- [ ] Pharmacy_X_Counter — organization — Verifier
- [ ] Pharmacy_X_Stock — organization — Holder
- [ ] Insurer_Demo — organization — Verifier
- [ ] Dr_A — human — Holder
- [ ] Dr_B — human — Holder
- [ ] (Patients and batch DIDs are created by the app at runtime — budget 4 more)

Deactivate the old test DIDs ("Tech Club", "Student Asha") only if we need the active slots;
they still count toward the 50 created.

## 3. Schemas (schemas/registry.json)
- [ ] mt-doctor-licence-v1
- [ ] mt-pharmacy-licence-v1
- [ ] mt-rx-v1
- [ ] mt-batch-v1
- [ ] mt-bill-v1
- [ ] mt-delegation-v1 (only if we build the stretch)

## 4. Issuer approvals
- [ ] Health_Regulator_TN → mt-doctor-licence-v1, mt-pharmacy-licence-v1
- [ ] City_Hospital → mt-rx-v1, mt-bill-v1
- [ ] Dr_B_Clinic → mt-rx-v1
- [ ] PharmaCo → mt-batch-v1
- [ ] Pharmacy_X → mt-bill-v1

## 5. Seed credentials
- [ ] PractitionerLicence → Dr_A, Dr_B
- [ ] PharmacyLicence → Pharmacy_X_Stock (and record it as Pharmacy X's licence)

## 6. Smoke test (console)
- [ ] Issue a test `mt-rx-v1` to a holder, present with diagnosis hidden, verify with nonce → Pass
- [ ] Verify the same presentation with a different nonce → Fail
- [ ] Find out how to set the revocation bit (open question 1) and record it here
