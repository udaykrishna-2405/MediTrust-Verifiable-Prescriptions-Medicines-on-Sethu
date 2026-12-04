# 12 · UI design system

**Six apps, one product.** Every screen is built from `@meditrust/ui` (`packages/ui`), so the
doctor app, the lab app, the patient vault, the pharmacy app, the public verify pages and the regulator view
share one look, one set of words for each status and one way of showing results. The apps already
compile to the **same stylesheet**.

## 1. Setup (already done in every app)

```tsx
// src/main.tsx
import '@meditrust/ui/styles.css';
```

```tsx
// src/App.tsx — every app uses AppShell
<AppShell app="pharmacy" linkComponent={Link} nav={nav} user={...}>
  <Routes>…</Routes>
</AppShell>
```

## 2. Tokens (`packages/ui/src/tokens.css`)

The only place colours, fonts, spacing and radii are defined. the team sets the final brand values here;
every app changes at once.

| Group | Tokens | Use |
| --- | --- | --- |
| Brand | `--mt-brand` (Sethu teal), `--mt-brand-strong`, `--mt-brand-soft` | Primary buttons, links, active nav, focus ring |
| Text | `--mt-ink`, `--mt-ink-muted`, `--mt-ink-faint` | Body, secondary, hints |
| Surfaces | `--mt-bg`, `--mt-surface`, `--mt-surface-sunken`, `--mt-border` | Page, cards, stripes |
| Trust roles | `--mt-issuer` (blue), `--mt-holder` (coral), `--mt-verifier` (grey) | Same as the four-triangle diagram |
| Status | `--mt-ok`, `--mt-warn`, `--mt-bad`, `--mt-info` (+ `-soft`) | Results and badges only |
| Type | `--mt-font`, `--mt-text-xs … 2xl` | Noto Sans family (covers Tamil and Hindi) |
| Space | `--mt-space-1 … 10` | 4 px grid |
| Shape | `--mt-radius-sm/-/-lg`, `--mt-shadow`, `--mt-tap` (48 px) | Cards, buttons, touch targets |

## 3. Components

| Component | Use it for | Never |
| --- | --- | --- |
| `AppShell` | Header (logo, app chip, user), nav tabs, demo banner, footer. `width="narrow"` for vault and verify | Build your own header or footer |
| `Page` | Title + subtitle + actions at the top of every screen | Use a bare `<h1>` |
| `Card` | Grouping a form or a block of details | Nest cards inside cards |
| `Button` | `primary` (one per screen, the next step), `secondary`, `danger` (revoke, cancel), `ghost` | Style `<button>` yourself |
| `TextField`, `SelectField`, `TextAreaField` | Every form input, with label, hint and error | Inputs without labels |
| `StatusBadge` | A status in a list or header (`active`, `suspended`, `recalled`, …) | Choose badge colours yourself |
| `ResultBanner` | The big answer on verify screens: Genuine, Verified now, Used up, Recalled | Show results as plain text |
| `CheckList` | The checks from `VerificationResult` / `OrderVerifyResult` | Rename checks per app |
| `KeyValue` | Licence details, order summary, batch info | Ad-hoc tables for two columns |
| `QrCode` | Every QR (Doctor Identity, Prescription, request, My ID) | Other QR libraries |
| `DataTable` | Lists for staff (licences, history, alerts) | Raw `<table>` styling |
| `EmptyState`, `Spinner`, `ErrorNotice` | Empty lists, loading, every API error | `alert()`, raw JSON, console-only errors |

## 4. One meaning per status

`statusInfo(status)` in `packages/ui/src/status.ts` maps every backend status to a tone and a word.
All apps use it, so "suspended" is always red and always says "Suspended".

| Tone | Colour | Statuses |
| --- | --- | --- |
| ok | green | `active`, `valid`, `issued`, `not_dispensed`, `genuine`, `verified` |
| warn | amber | `partly_dispensed`, `prescriber_licence_inactive` (needs pharmacist review), "compare the photo" |
| bad | red | `suspended`, `revoked`, `cancelled`, `expired`, `unknown`, `used_up`, `authorisation_invalid`, `invalid`, `recalled`, `already_dispensed`, `suspected_clone`, `failed`, `declined` |
| info | blue | `pending` (waiting for the patient or the doctor) |

Check names (`signature`, `not_revoked`, `doctor_approval`, …) get fixed wording from
`CHECK_LABELS`. Add new ones there, never in an app.

## 5. Screen patterns

**Verify screen** (verify-web pages, pharmacy result panel, doctor live check):
`Page` → `ResultBanner` → `Card` with `KeyValue` details → `Card` with `CheckList` → one action.

**Form screen** (prescribe, issue licence, create batch, recall):
`Page` → `Card` with fields → primary `Button` at the bottom → on success a `ResultBanner` and the
created item (QR or details).

**List screen** (history, licences, alerts): `Page` with a primary action on the right →
`DataTable` with a `StatusBadge` column → `EmptyState` when empty.

**QR screen** (Doctor Identity, Prescription, My ID, request): `Page` → centred `QrCode` with a
caption saying who should scan it → status below.

## 6. Writing

- Sentence case everywhere ("New order", not "New Order").
- Plain words for patients: "Used up", "Recalled — stop using this medicine", "This pharmacy is
  not licensed". Technical words (DID, nonce, Merkle) only in staff "Details" sections.
- Always say what is hidden: "Hidden from the pharmacy: diagnosis".
- Label every licence screen "Demo regulator" (the AppShell banner does this for the app).
- Vault and verify-web: all strings through `react-i18next`, keys in `src/locales/{en,ta,hi}.json`.

## 7. Accessibility and mobile

- Works at 360 px wide; the kit stacks key-value lists and shrinks results below 480 px.
- Touch targets ≥ 48 px; never remove focus rings; every input has a label.
- Colour is never the only signal: badges and results always include a word and an icon.

## 8. Changing the design

Need a new component or token? Add it to `packages/ui` in its own PR (reviewed by Uday and one app
owner), then use it. Never copy a component into an app and change it there.
