# 005 · Hospitals and clinics issue prescriptions

**Status:** Accepted

**Context.** Only 5 issuer DIDs are allowed. Making every doctor an issuer does not scale, and the team sketch shows the hospital as issuer.

**Decision.** City_Hospital (organization) and Dr_B_Clinic (a solo doctor, human) are prescription issuers. Doctors hold `PractitionerLicence` credentials; the hospital's issuance service signs only after the doctor's licence verifies and the doctor's passkey confirms. The prescription carries `prescriber_name` and `prescriber_reg_no`.

**Consequences.** Shows both models (hospital and solo clinic) within quota. Doctor accountability rests on the licence gate and passkey audit, not on the doctor's own issuer signature.
