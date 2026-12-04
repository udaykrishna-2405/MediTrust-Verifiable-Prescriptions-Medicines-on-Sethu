# Doctor app — `apps/doctor`

**Owner:** P2 (doctor + lab) · **Port:** 5101 · **Demo login:** dr.a@demo.meditrust

**Goal:** A licensed doctor checks the patient's health ID (T0), issues a prescription or test order from their own DID after reviewing and approving it (T2), and proves their licence with a permanent Doctor Identity QR (T1).

## Start

```bash
npm install                                 # once, from the repo root
npm run seed -w @meditrust/backend          # once
npm run dev -w @meditrust/backend           # API on :4000
npm run dev -w @meditrust/doctor
```

Built from `@meditrust/ui` ([docs/12](../../docs/12-ui-design-system.md)); calls the backend only through
`api` ([docs/13](../../docs/13-integration.md)); follows [AGENTS.md](../../AGENTS.md).

## Screens and the endpoints they call

| Route | Screen | What it does | API calls |
| --- | --- | --- | --- |
| `/` | Home | Own DID, live licence status, quick actions; suspended licence → banner, ordering disabled. | `getMe`, `getMyLicence` |
| `/consult` | Consult | Scan the patient's My ID QR → patient approves `patient-identity` → medicine or test form → review (8-char content hash) → Approve and sign order → Order QR + printable slip. | `createPresentationRequest`, `getPresentationRequest`, `createOrderDraft`, `issueOrder` |
| `/history` | History | My orders with fill status; **Print** any order again (A4 prescription with its Order QR); cancel with a reason (revokes on Sethu). | `listMyOrders`, `getPrescriptionPrint`, `cancelOrder` |
| `/reports` | Patient reports | Ask a patient to share a lab report or receipt (`report-to-doctor`) and see it verified. | `createPresentationRequest`, `getPresentationRequest` |
| `/identity` | My Doctor QR | Permanent Doctor Identity QR, the public profile behind it, and pending "Confirm in person" checks to approve after matching the code (also shown on Home). | `getDoctorProfile`, `listPendingDoctorChecks`, `respondDoctorCheck` |
| `/profile` | Profile | Name, organisation, role and DID; sign out. | `getMe` |

The contract is `contracts/openapi.yaml` (v1.0.0). Never call Sethu from an app: the backend holds the key.
