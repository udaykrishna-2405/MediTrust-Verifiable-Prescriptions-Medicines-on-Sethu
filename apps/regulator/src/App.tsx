import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, Button, SessionGate, useSession, ProfilePage } from '@meditrust/ui';
import { api, session } from './api';
import { Link } from './Link';
import { NAV } from './screens';
import { Licences } from './screens/Licences';
import { Alerts } from './screens/Alerts';
import { Batches } from './screens/Batches';
import { Recalls } from './screens/Recalls';
import { Issued } from './screens/Issued';
import { InvoicePrint } from './screens/InvoicePrint';

function RoleRoutes() {
  const { user } = useSession();
  return user.role === 'regulator' ? (
    <Routes>
      <Route path="/" element={<Licences />} />
      <Route path="/alerts" element={<Alerts />} />
      <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<Licences />} />
    </Routes>
  ) : (
    <Routes>
      <Route path="/" element={<Batches />} />
      <Route path="/recalls" element={<Recalls />} />
      <Route path="/invoices" element={<Issued />} />
      <Route path="/invoices/:credentialId" element={<InvoicePrint />} />
      <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<Batches />} />
    </Routes>
  );
}

export function App() {
  const { pathname } = useLocation();
  return (
    <SessionGate api={api} session={session} roles={['regulator', 'manufacturer']} title="Regulator and manufacturer sign-in"
      audience="The regulator licenses doctors, labs, pharmacies and manufacturers. Manufacturers create, ship and recall batches."
      accounts={[{ label: 'Regulator', email: 'regulator@demo.meditrust' }, { label: 'PharmaCo', email: 'qa@pharmaco.demo' }]}
      frame={(content, user, signOut) => (
        <AppShell app="regulator" linkComponent={Link}
          actor={user?.role === 'manufacturer' ? 'manufacturer' : 'government'} appLabel={user?.role === 'manufacturer' ? 'Manufacturer' : 'Government'}
          nav={user && (user.role === 'regulator' || user.role === 'manufacturer') ? NAV[user.role].map((n) => ({ ...n, active: n.href === pathname })) : undefined}
          user={user ? (user.orgName ?? user.displayName) : undefined} actions={user ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : undefined}>
          {content}
        </AppShell>
      )}>
      <RoleRoutes />
    </SessionGate>
  );
}
