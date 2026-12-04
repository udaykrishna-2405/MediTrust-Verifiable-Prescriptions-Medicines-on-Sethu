// Screens of the Pharmacy app (M3, owner P4 (pharmacy + batches)).
// Each entry is replaced by a real screen component; keep the paths stable (docs/08, docs/13).
export interface ScreenSpec { path: string; label: string; description: string; calls: string[] }

export const SCREENS: ScreenSpec[] = [
  {
    "path": "/",
    "label": "Dispense",
    "description": "Scan Order QR → patient shares medicine fields (purpose dispense) → checklist (Sethu checks + doctor passkey + licence + fills left) → scan packs → dispense → receipt to patient.",
    "calls": [
      "createPresentationRequest",
      "getPresentationRequest",
      "verifyPack",
      "createDispense"
    ]
  },
  {
    "path": "/stock",
    "label": "Stock",
    "description": "Batches received from manufacturers (batch credentials) with status; chain of custody per batch.",
    "calls": [
      "listStock",
      "getBatchHistory"
    ]
  },
  {
    "path": "/returns",
    "label": "Returns",
    "description": "Recalled, held or expired stock to send back; record the return.",
    "calls": [
      "listStockToReturn",
      "returnStock",
      "listRecalls"
    ]
  }
];
