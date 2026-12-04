import { Link as RouterLink } from 'react-router-dom';
import type { ShellLink } from '@meditrust/ui';

/** Router link for AppShell navigation (same in every app). */
export const Link: ShellLink = ({ href, children, ...rest }) => (
  <RouterLink to={href} {...rest}>
    {children}
  </RouterLink>
);
