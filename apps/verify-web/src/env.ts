export const VERIFY_WEB_URL: string = import.meta.env.VITE_VERIFY_WEB_URL ?? 'http://localhost:5105';

/** Where each app lives. Set VITE_*_URL when the apps are deployed; defaults are the dev ports. */
export const APP_URLS = {
  vault: import.meta.env.VITE_VAULT_URL ?? 'http://localhost:5102',
  doctor: import.meta.env.VITE_DOCTOR_URL ?? 'http://localhost:5101',
  pharmacy: import.meta.env.VITE_PHARMACY_URL ?? 'http://localhost:5103',
  lab: import.meta.env.VITE_LAB_URL ?? 'http://localhost:5106',
  regulator: import.meta.env.VITE_REGULATOR_URL ?? 'http://localhost:5104',
} as const;
