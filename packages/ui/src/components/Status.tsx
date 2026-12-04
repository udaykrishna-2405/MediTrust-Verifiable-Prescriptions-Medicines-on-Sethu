import type { ReactNode } from 'react';
import { checkLabel, statusInfo, type Tone } from '../status';

/** Small pill for a status value, e.g. <StatusBadge status="suspended" />. */
export function StatusBadge({ status, children }: { status: string; children?: ReactNode }) {
  const s = statusInfo(status);
  return <span className={`mt-badge mt-tone-${s.tone}`}>{children ?? s.label}</span>;
}

const ICONS: Record<Tone, string> = {
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  warn: 'M12 7v6M12 17h.01',
  bad: 'M7 7l10 10M17 7L7 17',
  info: 'M12 11v6M12 7h.01',
  neutral: 'M12 11v6M12 7h.01',
};

/**
 * The big answer on every verify screen: Genuine / Recalled / Verified now / Used up.
 * Pass `status` for the standard tone + label, or `tone` + `title` to override.
 */
export function ResultBanner({ status, tone, title, detail, children }: { status?: string; tone?: Tone; title?: ReactNode; detail?: ReactNode; children?: ReactNode }) {
  const info = status ? statusInfo(status) : { tone: tone ?? 'info', label: '' };
  const t = tone ?? info.tone;
  return (
    <div className={`mt-result mt-tone-${t}`} role="status">
      <span className="mt-result-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[t]} /></svg>
      </span>
      <div>
        <div className="mt-result-title">{title ?? info.label}</div>
        {detail && <p className="mt-result-detail">{detail}</p>}
        {children}
      </div>
    </div>
  );
}

export interface CheckItem { name: string; ok: boolean; detail?: string }

/** The list of checks from a VerificationResult / RxVerifyResult, with fixed wording. */
export function CheckList({ checks }: { checks: CheckItem[] }) {
  return (
    <ul className="mt-checks">
      {checks.map((c) => (
        <li key={c.name}>
          <span className={`mt-check-mark ${c.ok ? 'mt-check-ok' : 'mt-check-bad'}`} aria-hidden="true">{c.ok ? '✓' : '✕'}</span>
          <span>
            {checkLabel(c.name)}
            <span className="mt-sr-only">{c.ok ? ': passed' : ': failed'}</span>
            {c.detail && <span className="mt-check-detail">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
