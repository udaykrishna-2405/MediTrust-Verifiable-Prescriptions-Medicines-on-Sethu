# Setu credential schemas

**These eight files are what M5 registers on Setu. Every module builds claims from them.**

| File | Schema ID | Type | Format | Issuers |
| --- | --- | --- | --- | --- |
| `mt-practitioner-licence-v1.schema.json` | `mt-practitioner-licence-v1` | `PractitionerLicence` | SD-JWT | Health_Regulator_TN (seeded mock regulator in the demo) |
| `mt-rx-v1.schema.json` | `mt-rx-v1` | `Prescription` | SD-JWT | City_Hospital, Sunrise_Hospital |
| `mt-doctor-affiliation-v1.schema.json` | `mt-doctor-affiliation-v1` | `DoctorAffiliation` | SD-JWT | City_Hospital, Sunrise_Hospital |
| `mt-pharmacy-licence-v1.schema.json` | `mt-pharmacy-licence-v1` | `PharmacyLicence` | SD-JWT | Health_Regulator_TN |
| `mt-stockist-v1.schema.json` | `mt-stockist-v1` | `AuthorisedStockist` | VC-JWT | PharmaCo |
| `mt-batch-v1.schema.json` | `mt-batch-v1` | `MedicineBatch` | VC-JWT | PharmaCo |
| `mt-bill-v1.schema.json` | `mt-bill-v1` | `MedicalBill` | SD-JWT | City_Hospital, Sunrise_Hospital, Pharmacy_X |
| `mt-delegation-v1.schema.json` | `mt-delegation-v1` | `CareDelegation` (stretch) | VC-JWT | City_Hospital |

`registry.json` lists, per schema, which claims are **selectively disclosable** (tick
"Selectively disclosable" for exactly these in the console), which are always disclosed, **who
revokes it and the allowed reason codes** (see `docs/11-revocation.md`).

## Registering in the Sethu Console

For each schema: Schemas → Register a schema →
- Schema ID, Name, Version, Credential type: from `registry.json`.
- Author DID: the schema's issuer (regulator for the pharmacy and practitioner licences, a hospital for Rx/affiliation/bill, PharmaCo for batch/stockist).
- Claims: one field per property, type **Text** (or the enum where the file lists `enum`),
  Required as in the file's `required`, Selectively disclosable as in `registry.json`.
- Compare the console's "Generated JSON Schema" with the file before submitting.

## Rules

- No claim may be called `id`; Setu sets it to the holder's DID.
- All values are strings (see `docs/06-data-models.md` §1 and decision 006).
- Changing a registered schema means a **new ID** (`-v2`); Setu does not edit approved schemas.
  That needs a contract PR and costs one of our 10 schema slots.

## Demo labelling

`mt-practitioner-licence-v1` is issued by `Health_Regulator_TN`, a DID **we** create and seed. It
is not a real medical council. Every licence carries `register_source = "DEMO-SEED"` and every
screen that shows it says "Demo regulator". A real deployment swaps in the council's own DID
with no schema change.

None of these schemas is registered on Setu yet, so the changes to `mt-rx-v1` and
`mt-doctor-affiliation-v1` in contract v0.3.0 are edits, not new versions. After bootstrap, any
change needs a `-v2` ID.
