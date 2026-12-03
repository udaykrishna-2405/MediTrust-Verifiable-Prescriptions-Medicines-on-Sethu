# Setu credential schemas

**These six files are what M5 registers on Setu. Every module builds claims from them.**

| File | Schema ID | Type | Format | Issuers |
| --- | --- | --- | --- | --- |
| `mt-doctor-licence-v1.schema.json` | `mt-doctor-licence-v1` | `PractitionerLicence` | SD-JWT | Health_Regulator_TN |
| `mt-pharmacy-licence-v1.schema.json` | `mt-pharmacy-licence-v1` | `PharmacyLicence` | SD-JWT | Health_Regulator_TN |
| `mt-rx-v1.schema.json` | `mt-rx-v1` | `Prescription` | SD-JWT | City_Hospital, Dr_B_Clinic |
| `mt-batch-v1.schema.json` | `mt-batch-v1` | `MedicineBatch` | VC-JWT | PharmaCo |
| `mt-bill-v1.schema.json` | `mt-bill-v1` | `MedicalBill` | SD-JWT | City_Hospital, Pharmacy_X |
| `mt-delegation-v1.schema.json` | `mt-delegation-v1` | `CareDelegation` (stretch) | VC-JWT | City_Hospital |

`registry.json` lists, per schema, which claims are **selectively disclosable** (tick
"Selectively disclosable" for exactly these in the console) and which are always disclosed.

## Registering in the Sethu Console

For each schema: Schemas → Register a schema →
- Schema ID, Name, Version, Credential type: from `registry.json`.
- Author DID: Health_Regulator_TN (any of our issuer DIDs works; use the regulator for all).
- Claims: one field per property, type **Text** (or the enum where the file lists `enum`),
  Required as in the file's `required`, Selectively disclosable as in `registry.json`.
- Compare the console's "Generated JSON Schema" with the file before submitting.

## Rules

- No claim may be called `id`; Setu sets it to the holder's DID.
- All values are strings (see `docs/06-data-models.md` §1 and decision 006).
- Changing a registered schema means a **new ID** (`-v2`); Setu does not edit approved schemas.
  That needs a contract PR and costs one of our 10 schema slots.
