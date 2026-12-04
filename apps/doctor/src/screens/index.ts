// Screens of the Doctor app (M1, owner P2 (issuer apps)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Home",
    "description": "Signed-in doctor: DID, licence status (Demo regulator), quick actions.",
    "calls": [
      "getMe",
      "getDoctorProfile"
    ]
  },
  {
    "path": "/prescribe",
    "label": "New prescription",
    "description": "Scan patient mt:pat QR \u2192 drug template \u2192 Review (content hash) \u2192 Approve with passkey \u2192 Prescription QR + print sheet.",
    "calls": [
      "createPrescriptionDraft",
      "authorisePrescription"
    ]
  },
  {
    "path": "/history",
    "label": "History",
    "description": "My prescriptions with status; cancel with reason.",
    "calls": [
      "listMyPrescriptions",
      "cancelPrescription"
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
  },
  {
    "path": "/prescribers",
    "label": "Prescribers (admin)",
    "description": "hospital_admin: add/remove doctor DIDs; backend checks the T1 licence first; licence alerts.",
    "calls": [
      "listPrescribers",
      "addPrescriber",
      "removePrescriber",
      "listAlerts"
    ]
  }
];
