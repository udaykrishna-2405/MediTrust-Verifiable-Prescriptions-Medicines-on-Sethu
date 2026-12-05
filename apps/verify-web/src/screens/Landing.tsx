import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APP_URLS } from '../env';

/* ------------------------------------------------------------------ model: 6 actors, 9 trust triangles, 7 credentials */

export type ActorId = 'patient' | 'doctor' | 'pharmacy' | 'labs' | 'manufacturer' | 'government';

interface ActorInfo { name: string; title: string; badge: string; roles: string; summary: string; text: string; url: string }

export const ACTORS: Record<ActorId, ActorInfo> = {
  patient: { name: 'Patient', title: 'Patient vault', badge: 'Holder · Verifier', roles: 'Holder & Verifier (Issues Nothing)', url: APP_URLS.vault,
    summary: 'Holds ABHA Card, Prescription, and Lab Reports; verifies Doctor License and Pharmacy License.',
    text: 'Your ABHA health ID card, prescriptions, lab reports and receipts. You choose what to share.' },
  doctor: { name: 'Doctor', title: 'Doctor', badge: 'Issuer · Holder · Verifier', roles: 'Issuer, Holder & Verifier', url: APP_URLS.doctor,
    summary: 'Issues Prescriptions; holds Doctor License; verifies Patient ABHA Card, Labs License, and Lab Reports.',
    text: 'Verify patient ABHA ID and lab accreditation, then sign prescriptions and test orders from your DID.' },
  pharmacy: { name: 'Pharmacy', title: 'Pharmacy', badge: 'Holder · Verifier', roles: 'Holder & Verifier (+ Unverified Bills)', url: APP_URLS.pharmacy,
    summary: 'Holds Pharmacy License; verifies Prescriptions and Manufacturing License; issues Bills (unverified).',
    text: 'Verify doctor prescriptions and drug manufacturer licences, dispense genuine stock, and issue bills.' },
  labs: { name: 'Labs', title: 'Labs', badge: 'Issuer · Holder · Verifier', roles: 'Issuer, Holder & Verifier', url: APP_URLS.lab,
    summary: 'Issues Lab Reports; holds Labs License; verifies Doctor Prescriptions for diagnostic tests and scans.',
    text: 'Verify prescribed test orders and issue signed diagnostic lab reports straight to the patient.' },
  manufacturer: { name: 'Manufacturer', title: 'Manufacturer', badge: 'Holder · Verifier', roles: 'Holder & Verifier (+ Unverified Bills)', url: APP_URLS.regulator,
    summary: 'Holds Manufacturing License; verifies Pharmacy License before supplying stock; issues Bills (unverified).',
    text: 'Verify pharmacy licences before supplying stock, register batches, and issue wholesale invoices.' },
  government: { name: 'Government', title: 'Government (root issuer)', badge: 'Root Issuer', roles: 'Sole Root Identity Issuer', url: APP_URLS.regulator,
    summary: 'Onboards all five ecosystem entities via Sethu; anchors 5 identity credentials across 6 trust triangles.',
    text: 'Sole root identity issuer onboarding all five entities via Sethu; issue, suspend, or revoke licences.' },
};
const ORDER: ActorId[] = ['patient', 'doctor', 'pharmacy', 'labs', 'manufacturer', 'government'];

interface Triangle { num: number; segment: 'B2B' | 'B2C'; category: string; useCase: string; issuer: ActorId; credential: string; credentialDesc: string; holder: ActorId; verifier: ActorId }
const GOV = 'Government-Rooted Identity & Licensing';
const OPS = 'Operational / Clinical Workflow';
export const TRIANGLES: Triangle[] = [
  { num: 1, segment: 'B2C', category: GOV, useCase: 'Patient checks doctor authenticity before booking', issuer: 'government', credential: 'Doctor License', credentialDesc: 'Verified medical practitioner registration', holder: 'doctor', verifier: 'patient' },
  { num: 2, segment: 'B2C', category: GOV, useCase: 'Doctor verifies patient identity at consultation', issuer: 'government', credential: 'ABHA Card', credentialDesc: 'Unique 14-digit patient health identity', holder: 'patient', verifier: 'doctor' },
  { num: 3, segment: 'B2C', category: GOV, useCase: 'Patient checks pharmacy legitimacy', issuer: 'government', credential: 'Pharmacy License', credentialDesc: 'Authorized retail pharmacy registration', holder: 'pharmacy', verifier: 'patient' },
  { num: 4, segment: 'B2C', category: GOV, useCase: 'Doctor verifies diagnostic lab accreditation', issuer: 'government', credential: 'Labs License', credentialDesc: 'Accredited diagnostic laboratory registration', holder: 'labs', verifier: 'doctor' },
  { num: 5, segment: 'B2B', category: GOV, useCase: 'Pharmacy verifies drug supplier before procurement', issuer: 'government', credential: 'Manufacturing License', credentialDesc: 'Authorized drug manufacturing registration', holder: 'manufacturer', verifier: 'pharmacy' },
  { num: 6, segment: 'B2B', category: GOV, useCase: 'Manufacturer verifies pharmacy before supplying stock', issuer: 'government', credential: 'Pharmacy License', credentialDesc: 'Authorized retail pharmacy registration', holder: 'pharmacy', verifier: 'manufacturer' },
  { num: 7, segment: 'B2C', category: OPS, useCase: 'Dispensing prescribed medicines', issuer: 'doctor', credential: 'Prescription', credentialDesc: 'Patient & ABHA details, doctor license, diagnosis, medicines', holder: 'patient', verifier: 'pharmacy' },
  { num: 8, segment: 'B2C', category: OPS, useCase: 'Authorizing prescribed diagnostic tests / scans', issuer: 'doctor', credential: 'Prescription', credentialDesc: 'Patient & ABHA details, doctor license, diagnosis, test/scan orders', holder: 'patient', verifier: 'labs' },
  { num: 9, segment: 'B2C', category: OPS, useCase: 'Reviewing completed diagnostic results', issuer: 'labs', credential: 'Lab Reports', credentialDesc: 'Verified diagnostic test and scan results', holder: 'patient', verifier: 'doctor' },
];

const trianglesOf = (a: ActorId) => TRIANGLES.filter((t) => t.issuer === a || t.holder === a || t.verifier === a);
const connectedOf = (a: ActorId) => [...new Set(trianglesOf(a).flatMap((t) => [t.issuer, t.holder, t.verifier]).filter((x) => x !== a))];

/* Inline icons (Material Symbols shapes) so they render even when web fonts are blocked. */
const ICONS: Record<string, string> = {
  qr_code_scanner: 'M3 9V3h6v2H5v4H3zm0 12v-6h2v4h4v2H3zm12 0v-2h4v-4h2v6h-6zm4-12V5h-4V3h6v6h-2zM7 17h3v-3H7v3zm0-7h3V7H7v3zm7 7h3v-3h-3v3zm0-7h3V7h-3v3zM3 13v-2h18v2H3z',
  account_balance_wallet: 'M5 21q-.825 0-1.412-.587Q3 19.825 3 19V5q0-.825.588-1.413Q4.175 3 5 3h14q.825 0 1.413.587Q21 4.175 21 5v2.5h-2V5H5v14h14v-2.5h2V19q0 .825-.587 1.413Q19.825 21 19 21Zm8-4q-.825 0-1.412-.587Q11 15.825 11 15V9q0-.825.588-1.413Q12.175 7 13 7h7q.825 0 1.413.587Q22 8.175 22 9v6q0 .825-.587 1.413Q20.825 17 20 17Zm7-2V9h-7v6Zm-4-1.5q.625 0 1.062-.438.438-.437.438-1.062t-.438-1.062Q16.625 10.5 16 10.5t-1.062.438Q14.5 11.375 14.5 12t.438 1.062q.437.438 1.062.438Z',
  arrow_forward: 'M16.175 13H4v-2h12.175l-5.6-5.6L12 4l8 8-8 8-1.425-1.4Z',
  hub: 'M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM5 2.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm14 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM5 16.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm14 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM6.6 6.2l3.3 3.3-1 1-3.3-3.3Zm10.8 0 1 1-3.3 3.3-1-1Zm-8.5 8.3 1 1-3.3 3.3-1-1Zm6.2 0 3.3 3.3-1 1-3.3-3.3Z',
  chevron_left: 'M14 18l-6-6 6-6 1.4 1.4-4.6 4.6 4.6 4.6Z',
  chevron_right: 'M9.4 18 8 16.6l4.6-4.6L8 7.4 9.4 6l6 6Z',
  check_circle: 'm10.6 16.6 7.05-7.05-1.4-1.4-5.65 5.65-2.85-2.85-1.4 1.4ZM12 22q-2.075 0-3.9-.788-1.825-.787-3.175-2.137-1.35-1.35-2.137-3.175Q2 14.075 2 12t.788-3.9q.787-1.825 2.137-3.175 1.35-1.35 3.175-2.138Q9.925 2 12 2t3.9.787q1.825.788 3.175 2.138 1.35 1.35 2.137 3.175Q22 9.925 22 12t-.788 3.9q-.787 1.825-2.137 3.175-1.35 1.35-3.175 2.137Q14.075 22 12 22Z',
};
const Icon = ({ name }: { name: keyof typeof ICONS | string; fill?: boolean }) => (
  <svg className="lp-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d={ICONS[name] ?? ''} /></svg>
);
const Chip = ({ a, children }: { a: ActorId; children?: React.ReactNode }) => <span className={`lp-chip lp-a-${a}`}>{children ?? ACTORS[a].name}</span>;

/* ------------------------------------------------------------------ sign-in strip (under the header on every public page) */

export function SignInStrip() {
  return (
    <div className="lp-signin" role="navigation" aria-label="Sign in">
      <div className="lp-signin-inner">
        <span className="lp-signin-label">Sign in as</span>
        {ORDER.map((a) => <a key={a} href={ACTORS[a].url} className={`lp-pill lp-a-${a}`}>{ACTORS[a].name}</a>)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function Landing() {
  const [actor, setActor] = useState<ActorId>('patient');
  const [idx, setIdx] = useState(0);
  const inspector = useRef<HTMLDivElement>(null);
  const list = useMemo(() => trianglesOf(actor), [actor]);
  const tri = list[idx] ?? list[0];
  const connected = useMemo(() => connectedOf(actor), [actor]);

  const select = useCallback((a: ActorId, scroll = false, num?: number) => {
    setActor(a);
    const i = num ? trianglesOf(a).findIndex((t) => t.num === num) : 0;
    setIdx(i >= 0 ? i : 0);
    if (scroll) requestAnimationFrame(() => inspector.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, []);
  const step = useCallback((d: number) => setIdx((i) => (i + d + list.length) % list.length), [list.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  const ring = (a: ActorId) => (a === actor ? ' lp-ring' : connected.includes(a) ? ' lp-ring-soft' : '');
  const a = ACTORS[actor];

  return (
    <div className="lp">
      {/* Hero */}
      <section id="hero" className="lp-hero">
        <div className="lp-hero-text">
          <h1>No fake doctor. No reused prescription. <em>No fake medicine.</em></h1>
          <p>MediTrust turns health IDs, licences, prescriptions, lab reports and medicine batches into credentials anyone can verify on Sethu in seconds — without seeing your private data.</p>
          <div className="lp-cta">
            <a href="#trust-map" className="lp-btn lp-btn-primary"><Icon name="qr_code_scanner" />Explore Trust Triangles</a>
            <a href={APP_URLS.vault} className="lp-btn lp-btn-secondary"><span className="lp-purple"><Icon name="account_balance_wallet" /></span>Open my health vault</a>
          </div>
          <div className="lp-inline-links">
            <a href="/check">Check a medicine, doctor or document</a>
            <span aria-hidden="true">·</span>
            <a href="#triangle-matrix">Role matrix</a>
          </div>
        </div>
        <div className="lp-brand-card">
          <div className="lp-brand-row">
            <svg className="lp-mark" viewBox="0 0 80 56" fill="none" aria-hidden="true">
              <path d="M22 10C12.059 10 4 18.059 4 28C4 37.941 12.059 46 22 46C31.941 46 38 36 40 28C42 20 48.059 10 58 10C67.941 10 76 18.059 76 28C76 37.941 67.941 46 58 46C48.059 46 42 36 40 28C38 20 31.941 10 22 10Z" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
              <path d="M22 21V35M15 28H29" stroke="var(--mt-sethu)" strokeWidth="5" strokeLinecap="round" />
            </svg>
            <div><div className="lp-wordmark">MEDITRUST</div><div className="lp-mono">POWERED BY SETHU REGISTRY</div></div>
          </div>
          <div className="lp-kpis">
            <div className="lp-kpi lp-kpi-ok"><b>9</b><span>Triangles</span></div>
            <div className="lp-kpi"><b>6</b><span>Actors</span></div>
            <div className="lp-kpi"><b>7</b><span>Credentials</span></div>
          </div>
        </div>
      </section>

      {/* Workspaces */}
      <section className="lp-section">
        <div className="lp-section-head">
          <h2>Sign in to your workspace</h2>
          <span>Sign in, or inspect an actor’s connections &amp; trust triangles</span>
        </div>
        <div className="lp-cards">
          {ORDER.map((id) => (
            <div key={id} className={`lp-card lp-a-${id}`}>
              <div className="lp-card-top">
                <strong>{ACTORS[id].title}</strong>
                <span className="lp-chip-c">{ACTORS[id].badge}</span>
              </div>
              <p>{ACTORS[id].text}</p>
              <div className="lp-card-actions">
                <a href={ACTORS[id].url} className="lp-card-signin">Sign in <Icon name="arrow_forward" /></a>
                <button type="button" className="lp-link-btn" onClick={() => select(id, true)}>Inspect connections</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ecosystem map */}
      <section id="trust-map" className="lp-band">
        <div className="lp-band-inner">
          <div className="lp-map-head">
            <div>
              <h2 className="lp-h2-lg">MediTrust on Sethu: Who Issues, Who Holds, Who Verifies</h2>
              <p>Click any actor card below to open all of its connected actors and step through its trust triangles with the left/right controls.</p>
            </div>
            <div className="lp-legend">
              <span className="lp-st lp-st-ok">Green: Active</span>
              <span className="lp-st lp-st-warn">Yellow: Suspended</span>
              <span className="lp-st lp-st-bad">Red: Revoked</span>
            </div>
          </div>

          <button type="button" className={`lp-gov${ring('government')}`} onClick={() => select('government')}>
            <div className="lp-gov-head">
              <div><span className="lp-gov-badge">GOVERNMENT</span><span className="lp-gov-sub">Sole root identity issuer · Onboards all 5 entities via Sethu</span></div>
              <span className="lp-gov-hint">Click to inspect 6 Government-rooted triangles →</span>
            </div>
            <div className="lp-gov-grid">
              {([['patient', 'ABHA Card', 'to Patient'], ['doctor', 'Doctor License', 'to Doctor'], ['pharmacy', 'Pharmacy License', 'to Pharmacy'],
                ['labs', 'Labs License', 'to Labs'], ['manufacturer', 'Manufacturing License', 'to Manufacturer']] as const).map(([id, c, to]) => (
                <div key={c} className={`lp-gov-cred lp-a-${id}`}><b>{c}</b><span>{to}</span></div>
              ))}
            </div>
          </button>

          <div className="lp-sethu">
            <div><Icon name="hub" /><span>SETHU · Shared Trust Registry</span></div>
            <span className="lp-mono lp-sethu-spec">DIDs · public keys · approved issuers · credential status (active, suspended, revoked) · no personal data stored</span>
          </div>

          <div className="lp-zones">
            <div className="lp-zone lp-zone-b2b"><b>B2B Only · Supply Chain</b><span>No Patient Access</span></div>
            <div className="lp-zone lp-zone-bridge"><b>B2B + B2C Bridge</b><span>Shared</span></div>
            <div className="lp-zone lp-zone-b2c"><b>B2C · Clinical &amp; Patient Access</b><span>Patient-Facing</span></div>
          </div>

          <div className="lp-ops">
            <OpCard id="manufacturer" zone="b2b" tag="B2B · Holder · Verifier" ring={ring('manufacturer')} onPick={select}
              holds={<span className="lp-pillc lp-a-manufacturer">Manufacturing License</span>}
              issues={<span className="lp-plain">Bills (unverified)</span>}
              verifiesLabel="Verifies (B2B)" verifies={<span className="lp-pillc lp-tint lp-a-pharmacy">#6 Pharmacy License</span>} />
            <OpCard id="pharmacy" zone="bridge" tag="B2B + B2C · Shared" ring={ring('pharmacy')} onPick={select}
              holds={<span className="lp-pillc lp-a-pharmacy">Pharmacy License</span>}
              issues={<span className="lp-plain">Bills (unverified)</span>}
              verifiesLabel="Verifies (B2C & B2B)" verifies={<><span className="lp-pillc lp-tint lp-a-doctor">#7 Prescription</span><span className="lp-pillc lp-tint lp-a-manufacturer">#5 Manufacturing License</span></>} />
            <OpCard id="doctor" zone="b2c" tag="B2C · Issuer · Holder · Verifier" ring={ring('doctor')} onPick={select}
              holds={<span className="lp-pillc lp-a-doctor">Doctor License</span>}
              issues={<span className="lp-pillc lp-solid lp-a-doctor">Prescription (medicines + tests)</span>}
              verifiesLabel="Verifies (B2C)" verifies={<><span className="lp-pillc lp-a-patient">#2 ABHA Card</span><span className="lp-pillc lp-tint lp-a-labs">#4 Labs License · #9 Lab Report</span></>} />
            <OpCard id="labs" zone="b2c" tag="B2C · Issuer · Holder · Verifier" ring={ring('labs')} onPick={select}
              holds={<span className="lp-pillc lp-a-labs">Labs License</span>}
              issues={<span className="lp-pillc lp-solid lp-a-labs">Lab Reports (tests &amp; scans)</span>}
              verifiesLabel="Verifies (B2C)" verifies={<span className="lp-pillc lp-tint lp-a-doctor">#8 Prescription (test orders)</span>} />
          </div>

          <button type="button" className={`lp-op lp-patient-node lp-zone-b2c-bg lp-a-patient${ring('patient')}`} onClick={() => select('patient')}>
            <div className="lp-op-head"><span>Patient</span><small>B2C Only · Holder &amp; Verifier · Cannot Access Manufacturer</small></div>
            <div className="lp-op-body lp-two">
              <div><div className="lp-k">Holds (3 Credentials)</div><div className="lp-pills"><span className="lp-pillc lp-a-patient">ABHA Card</span><span className="lp-pillc lp-tint lp-a-doctor">Prescription</span><span className="lp-pillc lp-tint lp-a-labs">Lab Reports</span></div></div>
              <div><div className="lp-k">Verifies (B2C)</div><div className="lp-pills"><span className="lp-pillc lp-tint lp-a-doctor">#1 Doctor License</span><span className="lp-pillc lp-tint lp-a-pharmacy">#3 Pharmacy License</span></div></div>
            </div>
          </button>

          {/* Inspector */}
          <div id="actor-inspector" ref={inspector} className="lp-inspector">
            <div className="lp-insp-head">
              <div className="lp-insp-who">
                <span className={`lp-badge lp-a-${actor}`}>{a.name}</span>
                <div><b>{a.roles}</b><span>{a.summary}</span></div>
              </div>
              <div className="lp-switch">
                <button type="button" className="lp-step-btn" onClick={() => step(-1)} aria-label="Previous triangle"><Icon name="chevron_left" />Prev</button>
                <span className="lp-counter" aria-live="polite">{idx + 1} / {list.length}</span>
                <button type="button" className="lp-step-btn" onClick={() => step(1)} aria-label="Next triangle">Next<Icon name="chevron_right" /></button>
              </div>
            </div>

            <div className="lp-connected">
              <span>Connected Actors (click any connected actor to switch view):</span>
              <div>{connected.map((c) => <button key={c} type="button" className={`lp-chip lp-chip-btn lp-a-${c}`} onClick={() => select(c)}>{ACTORS[c].name}<Icon name="arrow_forward" /></button>)}</div>
            </div>

            <div className="lp-tri-card">
              <div className="lp-tri-meta">
                <div>
                  <span className="lp-tri-num">Triangle #{tri.num}</span>
                  <span className="lp-st lp-st-ok">{tri.segment}</span>
                  <span className="lp-tri-cat">{tri.category}</span>
                </div>
                <div className="lp-dots">{list.map((t, i) => <button key={t.num} type="button" className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} aria-label={`Triangle ${t.num}`}>#{t.num}</button>)}</div>
              </div>
              <h3>{tri.useCase}</h3>
              <div className="lp-tri-grid">
                <div className="lp-tri-canvas">
                  <svg viewBox="0 0 640 380" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <marker id="lp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--mt-manufacturer)" /></marker>
                      <marker id="lp-arrow-d" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--mt-sethu-2)" /></marker>
                    </defs>
                    <line x1="255" y1="92" x2="132" y2="286" stroke="var(--mt-manufacturer)" strokeWidth="2.5" markerEnd="url(#lp-arrow)" />
                    <line x1="238" y1="330" x2="402" y2="330" stroke="var(--mt-manufacturer)" strokeWidth="2.5" markerEnd="url(#lp-arrow)" />
                    <line x1="320" y1="92" x2="320" y2="152" stroke="var(--mt-sethu-2)" strokeWidth="2" strokeDasharray="6 5" markerEnd="url(#lp-arrow-d)" />
                    <line x1="454" y1="286" x2="372" y2="224" stroke="var(--mt-sethu-2)" strokeWidth="2" strokeDasharray="6 5" markerEnd="url(#lp-arrow-d)" />
                  </svg>
                  <div className={`lp-v lp-v-issuer lp-a-${tri.issuer}`}><small>Issuer</small><b>{ACTORS[tri.issuer].name}</b></div>
                  <div className="lp-v-registry"><b>Shared Registry</b><small className="lp-mono">Sethu</small></div>
                  <div className={`lp-v lp-v-holder lp-a-${tri.holder}`}><small>Holder</small><b>{ACTORS[tri.holder].name}</b></div>
                  <div className={`lp-v lp-v-verifier lp-a-${tri.verifier}`}><small>Verifier</small><b>{ACTORS[tri.verifier].name}</b></div>
                  <div className="lp-edge lp-edge-issue"><small>issues</small><b>{tri.credential}</b></div>
                  <div className="lp-edge lp-edge-reg"><small>registers key</small></div>
                  <div className="lp-edge lp-edge-check"><small>checks key &amp; status</small></div>
                  <div className="lp-edge lp-edge-present"><small>presents credential</small></div>
                </div>
                <div className="lp-checks">
                  <div>
                    <span className="lp-k">Credential in Triangle</span>
                    <b className="lp-cred-name">{tri.credential}</b>
                    <span className="lp-cred-desc">{tri.credentialDesc}</span>
                  </div>
                  <div className="lp-checklist">
                    <b>What the verifier checks</b>
                    <ul>
                      {['Is this really the issuer’s key?', 'Is the issuer accredited?', 'What do the fields mean?', 'Active, suspended, or revoked?'].map((q) => (
                        <li key={q}><span className="lp-ok-icon"><Icon name="check_circle" /></span>{q}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Matrix */}
      <section id="triangle-matrix" className="lp-section">
        <div className="lp-section-head lp-col">
          <h2>Complete Unique Trust Triangles (9)</h2>
          <span>Click any row to open that triangle in the interactive inspector above.</span>
        </div>
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead><tr><th>#</th><th>Segment</th><th>Use Case</th><th>Issuer</th><th>What Issuer Issues</th><th>Holder</th><th>Verifier</th></tr></thead>
            <tbody>
              {TRIANGLES.map((t) => (
                <tr key={t.num} tabIndex={0} onClick={() => select(t.holder, true, t.num)} onKeyDown={(e) => { if (e.key === 'Enter') select(t.holder, true, t.num); }}>
                  <td className="lp-mono">{t.num}</td>
                  <td><span className="lp-seg">{t.segment}</span></td>
                  <td>{t.useCase}</td>
                  <td><Chip a={t.issuer} /></td>
                  <td><b>{t.credential}</b></td>
                  <td><Chip a={t.holder} /></td>
                  <td><Chip a={t.verifier} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lp-callout">
          <b>Remaining Unmapped Items in the Ecosystem</b>
          <p><strong>Bills (Pharmacy &amp; Manufacturer):</strong> Both Pharmacy and Manufacturer issue Bills, with no verifier (Patient, Pharmacy, Insurer, or Audit Authority) mapped yet. <strong>Optional Triangle #10:</strong> Adding Patient as a verifier for Labs License (Government → Labs → Patient) brings the total to 10 unique triangles.</p>
        </div>
        <div className="lp-foot">
          <span>MediTrust on Sethu · Shared Trust Registry Architecture</span>
          <span className="lp-mono">6 Actors · 9 Trust Triangles · 7 Active Credentials</span>
        </div>
      </section>
    </div>
  );
}

function OpCard({ id, zone, tag, holds, issues, verifies, verifiesLabel, ring, onPick }: {
  id: ActorId; zone: 'b2b' | 'bridge' | 'b2c'; tag: string; holds: React.ReactNode; issues: React.ReactNode; verifies: React.ReactNode; verifiesLabel: string; ring: string; onPick: (a: ActorId) => void;
}) {
  return (
    <button type="button" className={`lp-op lp-zone-${zone}-bg lp-a-${id}${ring}`} onClick={() => onPick(id)}>
      <div className="lp-op-head"><span>{ACTORS[id].name}</span><small>{tag}</small></div>
      <div className="lp-op-body">
        <div><div className="lp-k">Holds</div>{holds}</div>
        <div><div className="lp-k">Issues</div>{issues}</div>
        <div><div className="lp-k">{verifiesLabel}</div><div className="lp-pills lp-col">{verifies}</div></div>
      </div>
    </button>
  );
}
