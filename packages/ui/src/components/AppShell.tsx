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
  /** Shows "Demo — the regulator is a seeded test DID" across the top. */
  demoBanner?: boolean;
  /** Full-width strip under the navigation (e.g. the landing page's sign-in links). */
  subheader?: ReactNode;
  /** Router link component; defaults to a plain <a>. */
  linkComponent?: ShellLink;
  children: ReactNode;
}

export function AppShell({ app, width, user, actions, nav, demoBanner = true, subheader, linkComponent: L = PlainLink, children }: AppShellProps) {
  const w = width ?? (app === 'vault' || app === 'verify' ? 'narrow' : 'wide');
  const widthClass = w === 'narrow' ? 'mt-width-narrow' : 'mt-width-wide';
  return (
    <div className="mt-shell">
      {demoBanner && (
        <div className="mt-demo-banner" role="note">
          Demo · the government regulator is a seeded test identity · fictional data only
        </div>
      )}
      <header className="mt-header">
        <div className={`mt-header-inner ${widthClass}`}>
          <L href="/" className="mt-brand">
            <img src={logoUrl} alt="MediTrust" />
          </L>
          <span className="mt-app-chip">{APP_NAMES[app]}</span>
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
