import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, Button, SessionGate, ProfilePage } from '@meditrust/ui';
import { api, session } from './api';
import { Link } from './Link';
import { NAV } from './screens';
import { TestOrders } from './screens/TestOrders';
import { Issued } from './screens/Issued';
import { RecordPage } from './screens/RecordPage';
import { Counter } from './screens/Counter';

export function App() {
  const { pathname } = useLocation();
  return (
    <SessionGate api={api} session={session} roles={['lab']} title="Lab sign-in" audience="For licensed diagnostic labs."
      accounts={[{ label: 'Apex Diagnostics', email: 'desk@apexdiag.demo' }]}
      frame={(content, user, signOut) => (
        <AppShell app="lab" linkComponent={Link} nav={user ? NAV.map((n) => ({ ...n, active: n.href === pathname })) : undefined}
          user={user ? (user.orgName ?? user.displayName) : undefined} actions={user ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : undefined}>
          {content}
        </AppShell>
      )}>
      <Routes>
        <Route path="/" element={<TestOrders />} />
        <Route path="/issued" element={<Issued />} />
        <Route path="/issued/:credentialId" element={<RecordPage />} />
        <Route path="/counter" element={<Counter />} />
        <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<TestOrders />} />
      </Routes>
    </SessionGate>
  );
}
