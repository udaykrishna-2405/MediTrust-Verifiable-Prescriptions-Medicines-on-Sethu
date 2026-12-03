# 005 · Hospitals and clinics issue prescriptions

**Status:** Accepted — extended by [008](008-doctor-identity-and-authorisation.md): the hospital still issues, but the doctor now has a regulator-issued licence on their own DID and authorises each prescription with a passkey + DID proof.

**Context.** Only 5 issuer DIDs are allowed. If doctors issued prescriptions, every verifier would have to re-check each doctor's credentials with the hospital or government. The team decided the hospital is the most trusted issuer.

**Decision.** Only hospitals (City_Hospital, Sunrise_Hospital) issue prescriptions. A hospital vets its doctors at hiring and issues each a `DoctorAffiliation`; it signs a prescription only while that affiliation is active and the doctor confirms with a passkey. The pharmacy checks the hospital's issuer approval, not the doctor — there is no pharmacy-to-doctor link. Prescriptions are time-bound (valid until) and the hospital revokes them when used up or cancelled. The prescription still names `prescriber_name` and `prescriber_reg_no` for the H1 register.

**Consequences.** One check at the counter; fits the quota. Doctors in private clinics with no hospital are out of scope (phase 2: the regulator onboards clinics as issuers). Doctor accountability rests on the hospital's affiliation and the passkey audit.
