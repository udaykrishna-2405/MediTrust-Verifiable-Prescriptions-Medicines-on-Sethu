import type { ComponentType, ReactNode } from 'react';
import logoUrl from '../../assets/meditrust-logo.png';

export type AppId = 'doctor' | 'lab' | 'vault' | 'pharmacy' | 'verify' | 'regulator';

/** Fixed names so every app is labelled the same way. */
export const APP_NAMES: Record<AppId, string> = {
  doctor: 'Doctor',
  lab: 'Lab',
  vault: 'Vault',
  pharmacy: 'Pharmacy',
  verify: 'Verify',
  regulator: 'Regulator',
};

/** Ecosystem actor whose colours a portal wears (see tokens.css). */
export type Actor = 'patient' | 'doctor' | 'pharmacy' | 'labs' | 'manufacturer' | 'government' | 'sethu';
export const APP_ACTOR: Record<AppId, Actor> = { vault: 'patient', doctor: 'doctor', pharmacy: 'pharmacy', lab: 'labs', regulator: 'government', verify: 'sethu' };

export interface NavItem { label: string; href: string; active?: boolean }

/** Lets apps plug in their router link (e.g. react-router's Link) so nav does not reload the page. */
export type ShellLink = ComponentType<{ href: string; className?: string; 'aria-current'?: 'page'; children: ReactNode }>;

const PlainLink: ShellLink = ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a>;

export interface AppShellProps {
  app: AppId;
  /** Mobile-first narrow column (vault, verify) or wide (staff apps). Defaults by app. */
  width?: 'narrow' | 'wide';
  /** Signed-in person or organisation shown on the right. */
  user?: ReactNode;
  /** Extra controls on the right of the header (language switch, logout). */
  actions?: ReactNode;
  nav?: NavItem[];
  /** Full-width strip under the navigation (e.g. the landing page's sign-in links). */
  subheader?: ReactNode;
  /** Router link component; defaults to a plain <a>. */
  linkComponent?: ShellLink;
  /** Override the actor colours (the regulator app is Government or Manufacturer by role). */
  actor?: Actor;
  /** Override the header chip text. */
  appLabel?: string;
  children: ReactNode;
}

export function AppShell({ app, width, user, actions, nav, subheader, linkComponent: L = PlainLink, actor, appLabel, children }: AppShellProps) {
  const w = width ?? (app === 'vault' || app === 'verify' ? 'narrow' : 'wide');
  const widthClass = w === 'narrow' ? 'mt-width-narrow' : 'mt-width-wide';
  return (
    <div className="mt-shell" data-actor={actor ?? APP_ACTOR[app]}>
      <header className="mt-header">
        <div className={`mt-header-inner ${widthClass}`}>
          <L href="/" className="mt-brand">
            <img src={logoUrl} alt="MediTrust" />
          </L>
          <span className="mt-app-chip">{appLabel ?? APP_NAMES[app]}</span>
          <span className="mt-header-spacer" />
          {user && <span className="mt-user">{user}</span>}
          {actions}
        </div>
      </header>
      {nav && nav.length > 0 && (
        <nav className="mt-nav" aria-label="Main">
          <div className={`mt-nav-inner ${widthClass}`}>
            {nav.map((n) => (
              <L key={n.href} href={n.href} aria-current={n.active ? 'page' : undefined}>
                {n.label}
              </L>
            ))}
          </div>
        </nav>
      )}
      {subheader}
      <main className={`mt-main ${widthClass}`}>{children}</main>
      <footer className="mt-footer">
        <div className={`mt-footer-inner ${widthClass}`}>
          <span>Every check is verified on Sethu · no personal data on-chain</span>
          <span>MediTrust · Team Sudo Phish</span>
        </div>
      </footer>
    </div>
  );
}
