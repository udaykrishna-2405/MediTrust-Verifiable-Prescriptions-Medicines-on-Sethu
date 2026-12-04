import { RecordPage } from './screens/RecordPage';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@meditrust/ui';
import { Link } from './Link';
import { NAV } from './screens';
import { Landing, SignInStrip } from './screens/Landing';
import { Check } from './screens/Check';
import { PackPage } from './screens/PackPage';
import { OrderPage } from './screens/OrderPage';
import { DoctorPage } from './screens/DoctorPage';
import { TrustedPage } from './screens/TrustedPage';
import { Recalls } from './screens/Recalls';
import './landing.css';

/** Public site: landing with sign-in links, plus whatever a phone camera opens. /p pack · /o order · /d doctor · /t counter. */
export function App() {
  const { pathname } = useLocation();
  const home = pathname === '/';
  return (
    <AppShell app="verify" width={home ? 'wide' : undefined} linkComponent={Link} subheader={<SignInStrip />}
      nav={NAV.map((n) => ({ ...n, active: n.href === pathname }))}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/check" element={<Check />} />
        <Route path="/p/:payload" element={<PackPage />} />
        <Route path="/o/:payload" element={<OrderPage />} />
        <Route path="/d/:payload" element={<DoctorPage />} />
        <Route path="/t/:payload" element={<TrustedPage />} />
        <Route path="/r/:payload" element={<RecordPage />} />
        <Route path="/recalls" element={<Recalls />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </AppShell>
  );
}
