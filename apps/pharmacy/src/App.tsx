import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, Button, SessionGate, ProfilePage } from '@meditrust/ui';
import { api, session } from './api';
import { Link } from './Link';
import { NAV } from './screens';
import { Dispense } from './screens/Dispense';
import { Stock } from './screens/Stock';
import { InvoicePrint } from './screens/InvoicePrint';
import { Returns } from './screens/Returns';
import { Issued } from './screens/Issued';
import { RecordPage } from './screens/RecordPage';
import { Counter } from './screens/Counter';

export function App() {
  const { pathname } = useLocation();
  return (
    <SessionGate api={api} session={session} roles={['pharmacist']} title="Pharmacy sign-in" audience="For licensed pharmacies."
      accounts={[{ label: 'Pharmacy X (licensed)', email: 'counter@pharmacyx.demo' }, { label: 'Pharmacy Y (no licence)', email: 'counter@pharmacyy.demo' }]}
      frame={(content, user, signOut) => (
        <AppShell app="pharmacy" linkComponent={Link} nav={user ? NAV.map((n) => ({ ...n, active: n.href === pathname })) : undefined}
          user={user ? (user.orgName ?? user.displayName) : undefined} actions={user ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : undefined}>
          {content}
        </AppShell>
      )}>
      <Routes>
        <Route path="/" element={<Dispense />} />
        <Route path="/stock" element={<Stock />} />
        <Route path="/stock/invoice/:credentialId" element={<InvoicePrint />} />
        <Route path="/returns" element={<Returns />} />
        <Route path="/receipts" element={<Issued />} />
        <Route path="/receipts/:credentialId" element={<RecordPage />} />
        <Route path="/counter" element={<Counter />} />
        <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<Dispense />} />
      </Routes>
    </SessionGate>
  );
}
