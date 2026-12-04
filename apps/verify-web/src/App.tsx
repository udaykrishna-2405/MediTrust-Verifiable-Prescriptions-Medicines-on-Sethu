import { useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { CONTRACT_VERSION } from '@meditrust/shared';
import { AppShell, StatusBadge } from '@meditrust/ui';
import { api } from './api';
import { Link } from './Link';
import { SCREENS } from './screens';
import { Planned } from './screens/Planned';

export function App() {
  const { pathname } = useLocation();
  const [backend, setBackend] = useState<'pending' | 'active' | 'failed'>('pending');

  useEffect(() => {
    api.getHealth().then(() => setBackend('active')).catch(() => setBackend('failed'));
  }, []);

  const nav = SCREENS.filter((s) => !s.path.includes(':')).map((s) => ({ label: s.label, href: s.path, active: s.path === pathname }));

  return (
    <AppShell
      app="verify"
      linkComponent={Link}
      nav={undefined}
      user={<StatusBadge status={backend}>{backend === 'active' ? `API v${CONTRACT_VERSION}` : backend === 'pending' ? 'Connecting…' : 'Backend offline'}</StatusBadge>}
    >
      <Routes>
        {SCREENS.map((s) => (
          <Route key={s.path} path={s.path} element={<Planned spec={s} />} />
        ))}
      </Routes>
    </AppShell>
  );
}
