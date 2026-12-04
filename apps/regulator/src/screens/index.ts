// Screens of the Regulator app (M5, owner P2 (issuer apps)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Doctor licences",
    "description": "T1: issue PractitionerLicence to a doctor DID, list, revoke with reason (Demo regulator).",
    "calls": [
      "listPractitionerLicences",
      "issuePractitionerLicence",
      "revokePractitionerLicence"
    ]
  },
  {
    "path": "/pharmacies",
    "label": "Pharmacy licences",
    "description": "T2: issue PharmacyLicence, list, revoke with reason.",
    "calls": [
      "listLicences",
      "issuePharmacyLicence",
      "revokeLicence"
    ]
  },
  {
    "path": "/batches",
    "label": "Batches (manufacturer)",
    "description": "T4: create batch, Merkle root, download pack QR sheet.",
    "calls": [
      "createBatch",
      "getBatch"
    ]
  },
  {
    "path": "/recalls",
    "label": "Recalls (manufacturer)",
    "description": "Revoke own batch: quality_recall / formulation_discontinued + text.",
    "calls": [
      "createRecall",
      "listRecalls"
    ]
  },
  {
    "path": "/alerts",
    "label": "Alerts",
    "description": "Clone alerts and reports on a map; revocation log; audit chain check.",
    "calls": [
      "listAlerts",
      "listRevocations",
      "verifyAuditChain"
    ]
  }
];
