import logoUrl from '@meditrust/ui/assets/meditrust-logo.png';
import { Link } from '../Link';
import { APP_URLS } from '../env';

/** Sign-in links shown under the header. Each opens that role's app (its own sign-in screen). */
export const PORTALS = [
  { key: 'vault', label: 'Patient', title: 'Patient vault', text: 'Your health ID card, prescriptions, lab reports and receipts. You choose what to share.', url: APP_URLS.vault },
  { key: 'doctor', label: 'Doctor', title: 'Doctor', text: 'Check the patient’s health ID, then sign prescriptions and test orders with your passkey.', url: APP_URLS.doctor },
  { key: 'pharmacy', label: 'Pharmacy', title: 'Pharmacy', text: 'Verify the order without seeing the diagnosis, sell genuine stock, send a signed receipt.', url: APP_URLS.pharmacy },
  { key: 'lab', label: 'Lab', title: 'Lab', text: 'Run ordered tests and send an encrypted, signed report straight to the patient.', url: APP_URLS.lab },
  { key: 'regulator', label: 'Manufacturer', title: 'Manufacturer', text: 'Register batches, ship only to licensed pharmacies with an invoice, recall in one step.', url: APP_URLS.regulator },
  { key: 'regulator-gov', label: 'Government', title: 'Government (demo regulator)', text: 'Issue health IDs and licences; suspend or revoke them for everyone at once.', url: APP_URLS.regulator },
] as const;

export function SignInStrip() {
  return (
    <div className="lp-signin" role="navigation" aria-label="Sign in">
      <div className="lp-signin-inner">
        <span className="lp-signin-label">Sign in as</span>
        {PORTALS.map((p) => <a key={p.key} href={p.url}>{p.label}</a>)}
      </div>
    </div>
  );
}

const STEPS = [
  ['Government', 'Gives each patient a health ID and licenses every doctor, lab, pharmacy and manufacturer.'],
  ['Doctor', 'Verifies the patient’s ID, then signs the order with a passkey from their own DID.'],
  ['Pharmacy & lab', 'See only what they need — never the diagnosis — and give back a signed receipt or report.'],
  ['Manufacturer', 'Ships signed batches only to licensed pharmacies; a recall reaches the patient’s phone.'],
];

export function Landing() {
  return (
    <>
      <section className="lp-hero">
        <div>
          <h1>No fake doctor. No reused prescription. <em>No fake medicine.</em></h1>
          <p>MediTrust turns health IDs, licences, prescriptions, lab reports and medicine batches into credentials anyone can verify on Sethu in seconds — without seeing your private data.</p>
          <div className="mt-row">
            <Link href="/check" className="mt-btn mt-btn-primary">Check a medicine or doctor</Link>
            <a href={APP_URLS.vault} className="mt-btn mt-btn-secondary">Open my health vault</a>
          </div>
        </div>
        <div className="lp-hero-logo"><img src={logoUrl} alt="MediTrust" /></div>
      </section>

      <h2 className="lp-section-title">Sign in to your workspace</h2>
      <div className="lp-grid">
        {PORTALS.map((p) => (
          <a key={p.key} className="lp-portal" href={p.url}>
            <strong>{p.title}</strong>
            <span>{p.text}</span>
            <em>Sign in →</em>
          </a>
        ))}
      </div>

      <h2 className="lp-section-title">How trust flows</h2>
      <div className="lp-grid">
        {STEPS.map(([t, d], i) => <div key={t} className="lp-step"><b>{i + 1} · {t}</b><p>{d}</p></div>)}
      </div>
    </>
  );
}
