import { followPageHost } from '@meditrust/shared';

export const VERIFY_WEB_URL: string = followPageHost(import.meta.env.VITE_VERIFY_WEB_URL ?? 'http://localhost:5105');

/** Where each app lives. Set VITE_*_URL when the apps are deployed; defaults are the dev ports. */
export const APP_URLS = {
  vault: followPageHost(import.meta.env.VITE_VAULT_URL ?? 'http://localhost:5102'),
  doctor: followPageHost(import.meta.env.VITE_DOCTOR_URL ?? 'http://localhost:5101'),
  pharmacy: followPageHost(import.meta.env.VITE_PHARMACY_URL ?? 'http://localhost:5103'),
  lab: followPageHost(import.meta.env.VITE_LAB_URL ?? 'http://localhost:5106'),
  regulator: followPageHost(import.meta.env.VITE_REGULATOR_URL ?? 'http://localhost:5104'),
} as const;
