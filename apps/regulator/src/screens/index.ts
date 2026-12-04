// Screens of the Regulator app (M5, owner P2 (doctor + lab + regulator apps)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Licences",
    "description": "T1: issue a licence to a doctor, lab, pharmacy or manufacturer DID; list; suspend / reinstate / revoke with reason (Demo regulator).",
    "calls": [
      "listLicences",
      "issueLicence",
      "suspendCredential",
      "reinstateCredential",
      "revokeCredential"
    ]
  },
  {
    "path": "/batches",
    "label": "Batches (manufacturer)",
    "description": "T4: create batch → Merkle root + Sethu asset; download pack QR sheet; dispatch to a licensed pharmacy (asset transfer + batch credential).",
    "calls": [
      "createBatch",
      "getBatch",
      "dispatchBatch",
      "getBatchHistory"
    ]
  },
  {
    "path": "/recalls",
    "label": "Recalls (manufacturer)",
    "description": "Recall (revoke), hold (suspend) or release (reinstate) a batch; shows pharmacies and patients notified.",
    "calls": [
      "createRecall",
      "listRecalls"
    ]
  },
  {
    "path": "/alerts",
    "label": "Alerts",
    "description": "Clone alerts and reports; status-change log; audit chain check.",
    "calls": [
      "listAlerts",
      "listRevocations",
      "verifyAuditChain"
    ]
  }
];
