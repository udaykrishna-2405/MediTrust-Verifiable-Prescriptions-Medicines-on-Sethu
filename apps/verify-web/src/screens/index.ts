// Screens of the Verify app (M3, owner P3 (patient side)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Verify",
    "description": "Landing: explains the three QR codes people can scan.",
    "calls": [
      "getHealth"
    ]
  },
  {
    "path": "/d/:payload",
    "label": "Doctor Identity",
    "description": "Licence with live status, Demo regulator label, Confirm in person (match code), Report.",
    "calls": [
      "getDoctorProfile",
      "startDoctorCheck",
      "getDoctorCheck",
      "createReport"
    ]
  },
  {
    "path": "/r/:payload",
    "label": "Prescription",
    "description": "Issued by, approved by (passkey \u2713), doctor's licence now, dispensing status \u2014 never drug, diagnosis or patient.",
    "calls": [
      "verifyPrescriptionQr",
      "getDoctorAuthorisation"
    ]
  },
  {
    "path": "/p/:payload",
    "label": "Medicine pack",
    "description": "Genuine / Recalled / Expired / Already dispensed / Suspected copy + maker, batch, expiry, reason, Report.",
    "calls": [
      "verifyPack",
      "getBatch",
      "createReport"
    ]
  },
  {
    "path": "/rx",
    "label": "Paper prescription",
    "description": "Fetch encrypted PDF from IPFS, decrypt in the browser with the key after #.",
    "calls": []
  }
];
