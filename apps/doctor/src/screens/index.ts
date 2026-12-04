// Screens of the Doctor app (M1, owner P2 (doctor + lab + regulator apps)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Home",
    "description": "Signed-in doctor: own DID, licence status from Sethu (Demo regulator), quick actions. Licence suspended → banner, ordering disabled.",
    "calls": [
      "getMe",
      "getMyLicence"
    ]
  },
  {
    "path": "/order",
    "label": "New order",
    "description": "Scan patient mt:pat QR → Medicine or Test → Review (summary + 8-char content hash) → Approve with passkey → Order QR + print slip.",
    "calls": [
      "createOrderDraft",
      "issueOrder"
    ]
  },
  {
    "path": "/history",
    "label": "History",
    "description": "My orders with fill status (e.g. 5 of 10 given); cancel with reason (revokes on Sethu).",
    "calls": [
      "listMyOrders",
      "cancelOrder"
    ]
  },
  {
    "path": "/reports",
    "label": "Patient reports",
    "description": "Ask a patient to share a lab report or receipt (purpose report-to-doctor) and see it verified.",
    "calls": [
      "createPresentationRequest",
      "getPresentationRequest"
    ]
  },
  {
    "path": "/identity",
    "label": "My Doctor QR",
    "description": "Permanent Doctor Identity QR (verifyWebUrl(base,'doc',{v:1,did})) + live check requests with match code.",
    "calls": [
      "getDoctorProfile",
      "listPendingDoctorChecks",
      "respondDoctorCheck"
    ]
  }
];
