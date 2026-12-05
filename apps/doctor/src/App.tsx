import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, Button, SessionGate, ProfilePage } from '@meditrust/ui';
import { api, session } from './api';
import { Link } from './Link';
import { NAV } from './screens';
import { Home } from './screens/Home';
import { Consult } from './screens/Consult';
import { History } from './screens/History';
import { PrescriptionPrintPage } from './screens/PrescriptionPrintPage';
import { Labs } from './screens/Labs';
import { Reports } from './screens/Reports';
import { Identity } from './screens/Identity';

export function App() {
  const { pathname } = useLocation();
  return (
    <SessionGate api={api} session={session} roles={['doctor']} title="Doctor sign-in" audience="For licensed doctors. Every order is signed from your own DID."
      accounts={[{ label: 'Dr. A (licensed)', email: 'dr.a@demo.meditrust' }, { label: 'Dr. B', email: 'dr.b@demo.meditrust' }]}
      frame={(content, user, signOut) => (
        <AppShell app="doctor" linkComponent={Link} nav={user ? NAV.map((n) => ({ ...n, active: n.href === pathname })) : undefined}
          user={user?.displayName} actions={user ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : undefined}>
          {content}
        </AppShell>
      )}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/consult" element={<Consult />} />
        <Route path="/history" element={<History />} />
        <Route path="/history/:orderId/print" element={<PrescriptionPrintPage />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/labs" element={<Labs />} />
        <Route path="/identity" element={<Identity />} />
        <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </SessionGate>
  );
}
