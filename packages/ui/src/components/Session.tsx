/**
 * SessionGate: shows SignIn until the user is signed in with a role this app accepts, then renders
 * the app. Every app wraps its routes in it. useSession() gives the signed-in user and signOut().
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ApiClient, User } from '@meditrust/shared';
import { Button } from './Button';
import { Page } from './Page';
import { ResultBanner } from './Status';
import { Spinner } from './Data';
import { SignIn } from './SignIn';

export interface SessionStore { get: () => string | null; set: (t: string) => void; clear: () => void }
interface Ctx { user: User; signOut: () => void; setUser: (u: User) => void }
const SessionContext = createContext<Ctx | null>(null);

export function useSession(): Ctx {
  const c = useContext(SessionContext);
  if (!c) throw new Error('useSession must be used inside <SessionGate>');
  return c;
}

export interface SessionGateProps {
  api: ApiClient;
  session: SessionStore;
  roles: User['role'][];
  title: string;
  audience?: string;
  allowSignUp?: boolean;
  demoAccounts?: { label: string; email: string }[];
  /** Wraps every state (sign-in and app) — use it for AppShell so the header is always there. */
  frame?: (content: ReactNode, user: User | null, signOut: () => void) => ReactNode;
  children: ReactNode;
}

export function SessionGate({ api, session, roles, title, audience, allowSignUp, demoAccounts, frame = (c) => c, children }: SessionGateProps) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(!!session.get());

  useEffect(() => {
    if (!session.get()) return;
    api.getMe().then(setUser).catch(() => session.clear()).finally(() => setChecking(false));
  }, [api, session]);

  const signOut = () => { api.logout().catch(() => undefined); session.clear(); setUser(null); };

  if (checking) return <>{frame(<Spinner label="Checking your session" />, null, signOut)}</>;
  if (!user) {
    return frame(
      <Page title={title} subtitle={audience}>
        <SignIn api={api} allowSignUp={allowSignUp} demoAccounts={demoAccounts} demoPassword="Demo@12345"
          onSignedIn={(r) => { session.set(r.token!); setUser(r.user); }} />
      </Page>, null, signOut,
    );
  }
  if (!roles.includes(user.role)) {
    return frame(
      <Page title={title}>
        <ResultBanner tone="bad" title="This app is not for your account" detail={`You are signed in as a ${user.role}. Open the MediTrust app for your role.`} />
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </Page>, user, signOut,
    );
  }
  return <SessionContext.Provider value={{ user, signOut, setUser }}>{frame(children, user, signOut)}</SessionContext.Provider>;
}
