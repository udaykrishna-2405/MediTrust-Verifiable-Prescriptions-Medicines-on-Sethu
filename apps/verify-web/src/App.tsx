import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@meditrust/ui';
import { Link } from './Link';
import { NAV } from './screens';
import { Home } from './screens/Home';
import { PackPage } from './screens/PackPage';
import { OrderPage } from './screens/OrderPage';
import { DoctorPage } from './screens/DoctorPage';
import { TrustedPage } from './screens/TrustedPage';
import { Recalls } from './screens/Recalls';

/** Public: whatever a phone camera opens. /p pack · /o order · /d doctor · /t trusted counter. */
export function App() {
  const { pathname } = useLocation();
  return (
    <AppShell app="verify" linkComponent={Link} nav={NAV.map((n) => ({ ...n, active: n.href === pathname }))}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/p/:payload" element={<PackPage />} />
        <Route path="/o/:payload" element={<OrderPage />} />
        <Route path="/d/:payload" element={<DoctorPage />} />
        <Route path="/t/:payload" element={<TrustedPage />} />
        <Route path="/recalls" element={<Recalls />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </AppShell>
  );
}
