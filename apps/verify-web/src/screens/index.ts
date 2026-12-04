// Screens of the Verify app (M4, owner P3 (vault + verify-web)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Check",
    "description": "Scan or paste any MediTrust QR.",
    "calls": []
  },
  {
    "path": "/p/:payload",
    "label": "Pack",
    "description": "Genuine / recalled / on hold / expired / already sold / suspected clone; batch chain of custody; report.",
    "calls": [
      "verifyPack",
      "getBatchHistory",
      "createReport"
    ]
  },
  {
    "path": "/o/:payload",
    "label": "Order",
    "description": "Is this prescription or test slip real? Doctor licensed, passkey-approved, fill status — no medical details.",
    "calls": [
      "verifyOrderQr"
    ]
  },
  {
    "path": "/d/:payload",
    "label": "Doctor",
    "description": "Licence status + photo; Confirm in person (live check with match code); report.",
    "calls": [
      "getDoctorProfile",
      "startDoctorCheck",
      "getDoctorCheck",
      "createReport"
    ]
  },
  {
    "path": "/recalls",
    "label": "Recalls",
    "description": "Public recall feed.",
    "calls": [
      "listRecalls"
    ]
  }
];
