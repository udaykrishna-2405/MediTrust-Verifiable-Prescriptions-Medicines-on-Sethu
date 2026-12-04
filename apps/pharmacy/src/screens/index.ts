// Screens of the Pharmacy app (M3, owner P4 (pharmacy + medicine)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "New sale",
    "description": "Scan Prescription QR (mt:rx) \u2192 request goes to patient's vault, or show mt:req QR \u2192 poll \u2192 result panel with all checks.",
    "calls": [
      "verifyPrescriptionQr",
      "createPresentationRequest",
      "getPresentationRequest",
      "getDoctorAuthorisation"
    ]
  },
  {
    "path": "/dispense",
    "label": "Scan packs and dispense",
    "description": "Scan each pack (T4 proof + recall) \u2192 quantity \u2264 max per fill \u2192 dispense record to vault.",
    "calls": [
      "verifyPack",
      "createDispense"
    ]
  },
  {
    "path": "/register",
    "label": "H1 register",
    "description": "Today's dispenses (session view).",
    "calls": []
  },
  {
    "path": "/returns",
    "label": "Return to manufacturer",
    "description": "Recalled, discontinued or expired stock to send back.",
    "calls": [
      "listStockToReturn",
      "returnStock"
    ]
  }
];
