# Credential schemas

Four schemas, one per trust triangle ([decision 009](../docs/decisions/009-four-triangles.md)).
They are the source of truth for claim names. `packages/shared/src/credentials.ts` mirrors them,
and `registry.json` lists who issues, what is disclosable and the revocation reason codes.

| Triangle | File | Schema ID | Credential type | Format | Issuer (Sethu issuer approval) |
| --- | --- | --- | --- | --- | --- |
| T1 Doctor licence | `mt-practitioner-licence-v1.schema.json` | `mt-practitioner-licence-v1` | `PractitionerLicence` | SD-JWT | Health_Regulator_TN (seeded mock regulator) |
| T2 Pharmacy licence | `mt-pharmacy-licence-v1.schema.json` | `mt-pharmacy-licence-v1` | `PharmacyLicence` | SD-JWT | Health_Regulator_TN (seeded mock regulator) |
| T3 Prescription | `mt-rx-v1.schema.json` | `mt-rx-v1` | `Prescription` | SD-JWT | City_Hospital |
| T4 Medicine batch | `mt-batch-v1.schema.json` | `mt-batch-v1` | `MedicineBatch` | VC-JWT | PharmaCo |

## Rules

- Every claim value is a string ([decision 006](../docs/decisions/006-strings-for-claim-values.md)).
- No personal data goes on Sethu: only DIDs, schemas, issuer approvals, hashes and revocation bits.
- Only the issuer revokes: the regulator revokes licences, the hospital revokes prescriptions,
  the manufacturer revokes batches.

## Registering in the Sethu Console

1. Schemas → New schema → paste the `properties` and `required` of the file.
2. Author DID: the schema's issuer (regulator for both licences, City_Hospital for `mt-rx-v1`,
   PharmaCo for `mt-batch-v1`).
3. Wait for operator approval, then request issuer approval for that (DID, schema) pair.
4. Record the schema ID in `.env.shared` (never commit) and tick `scripts/sethu-bootstrap.md`.

## Demo labelling

Both licences are issued by `Health_Regulator_TN`, a DID **we** create and seed. It is not a real
medical council or drug controller. Every PractitionerLicence carries
`register_source = "DEMO-SEED"` and every screen that shows a licence says "Demo regulator". A real
deployment swaps in the regulator's own DID with no schema change.

None of these schemas is registered on Sethu yet, so edits before bootstrap need no new version.
After bootstrap, any change needs a `-v2` ID.
