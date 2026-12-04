// Screens of the Lab app (M6, owner P2 (doctor + lab + regulator apps)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Test orders",
    "description": "Scan the patient's Order QR (or show a request QR) → patient shares tests only (purpose run-test) → verified checklist.",
    "calls": [
      "createPresentationRequest",
      "getPresentationRequest",
      "getMyLicence"
    ]
  },
  {
    "path": "/report",
    "label": "Issue report",
    "description": "Enter result summary, attach PDF (encrypted off-chain), bill amount → issue test_report to the patient; the order closes.",
    "calls": [
      "createTestReport"
    ]
  },
  {
    "path": "/issued",
    "label": "Issued reports",
    "description": "Reports this lab issued; withdraw a wrong result (revoke) or put one under review (suspend / reinstate).",
    "calls": [
      "revokeCredential",
      "suspendCredential",
      "reinstateCredential",
      "getCredentialStatus"
    ]
  }
];
