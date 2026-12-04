import { followPageHost } from '@meditrust/shared';

export const VERIFY_WEB_URL: string = followPageHost(import.meta.env.VITE_VERIFY_WEB_URL ?? 'http://localhost:5105');
