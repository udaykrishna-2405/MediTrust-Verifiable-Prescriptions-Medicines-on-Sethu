// Screens of the Vault app (M2, owner P3 (vault + verify-web)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Wallet",
    "description": "Credentials grouped: Doctor orders, Lab reports, Receipts; live status (active / suspended / revoked). Patient mt:pat QR.",
    "calls": [
      "getVaultCredentials",
      "ackVaultCredentials",
      "getMe"
    ]
  },
  {
    "path": "/scan",
    "label": "Scan",
    "description": "Scan a verifier's mt:req QR.",
    "calls": [
      "getPresentationRequest"
    ]
  },
  {
    "path": "/inbox",
    "label": "Requests",
    "description": "Requests sent after a pharmacy, lab or doctor scanned my Order QR.",
    "calls": [
      "getVaultRequests"
    ]
  },
  {
    "path": "/share/:requestId",
    "label": "Share",
    "description": "Consent screen: who is asking (licence status), purpose, exactly which fields leave the phone (diagnosis never). Approve.",
    "calls": [
      "getPresentationRequest",
      "respondPresentationRequest"
    ]
  },
  {
    "path": "/alerts",
    "label": "Alerts",
    "description": "Recall alerts: a batch on one of my receipts was recalled or held — what to do.",
    "calls": [
      "getVaultAlerts"
    ]
  },
  {
    "path": "/login",
    "label": "Sign in",
    "description": "Phone OTP; first login creates my Sethu DID.",
    "calls": [
      "requestOtp",
      "verifyOtp"
    ]
  }
];
