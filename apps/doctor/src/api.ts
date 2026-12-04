// The ONLY way this app talks to the backend. Same file in every app — do not fork it.
import { createApiClient, followPageHost } from '@meditrust/shared';

const TOKEN_KEY = 'meditrust.token';

export const session = {
  get: (): string | null => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export const api = createApiClient({
  baseUrl: followPageHost(import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000'),
  getToken: session.get,
  onUnauthorized: session.clear,
});
