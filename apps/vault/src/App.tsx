import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, Button, SessionGate, ProfilePage } from '@meditrust/ui';
import { api, session } from './api';
import { Link } from './Link';
import { NAV } from './screens';
import { Wallet } from './screens/Wallet';
import { CredentialDetail } from './screens/CredentialDetail';
import { PrescriptionPrintPage } from './screens/PrescriptionPrintPage';
import { Scan } from './screens/Scan';
import { Inbox } from './screens/Inbox';
import { Share } from './screens/Share';
import { Alerts } from './screens/Alerts';

export function App() {
  const { pathname } = useLocation();
  return (
    <SessionGate api={api} session={session} roles={['patient']} title="Your health vault" allowSignUp
      audience="Your health ID, prescriptions, lab reports and receipts — on your phone, shared only when you say so."
      accounts={[{ label: 'Asha', email: 'asha@demo.meditrust' }, { label: 'Ravi', email: 'ravi@demo.meditrust' }]}
      frame={(content, user, signOut) => (
        <AppShell app="vault" linkComponent={Link} nav={user ? NAV.map((n) => ({ ...n, active: n.href === '/' ? pathname === '/' : pathname.startsWith(n.href) })) : undefined}
          user={user?.displayName} actions={user ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : undefined}>
          {content}
        </AppShell>
      )}>
      <Routes>
        <Route path="/" element={<Wallet />} />
        <Route path="/credential/:id" element={<CredentialDetail />} />
        <Route path="/print/:orderId" element={<PrescriptionPrintPage />} />
        <Route path="/scan" element={<Scan />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/share/:requestId" element={<Share />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/profile" element={<ProfilePage api={api} />} />
        <Route path="*" element={<Wallet />} />
      </Routes>
    </SessionGate>
  );
}
