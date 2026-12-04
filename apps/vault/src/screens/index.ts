// Screens of the My Health Vault app (M2, owner P3 (patient side)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "My prescriptions",
    "description": "Prescription cards with their Prescription QR, quantity left, expiry, 'Approved by Dr. A \u00b7 issued by City Hospital'.",
    "calls": [
      "getVaultCredentials",
      "getVaultDispenses",
      "ackVaultCredentials"
    ]
  },
  {
    "path": "/share",
    "label": "Share with pharmacy",
    "description": "Inbox request (pharmacist scanned my Prescription QR) or scan mt:req \u2192 pharmacy licence check \u2192 consent (diagnosis hidden) \u2192 respond.",
    "calls": [
      "getVaultRequests",
      "getPresentationRequest",
      "respondPresentationRequest"
    ]
  },
  {
    "path": "/medicines",
    "label": "My medicines",
    "description": "Dispense records with pharmacy, batch and date; recall alerts with reason.",
    "calls": [
      "getVaultDispenses",
      "listRecalls"
    ]
  },
  {
    "path": "/id",
    "label": "My ID",
    "description": "mt:pat QR for the doctor; profile kept on this phone only.",
    "calls": [
      "getMe"
    ]
  },
  {
    "path": "/login",
    "label": "Sign in",
    "description": "Phone number \u2192 OTP (demo 123456) \u2192 DID created on first login.",
    "calls": [
      "requestOtp",
      "verifyOtp"
    ]
  }
];
