/**
 * Dev URLs in .env are localhost. When someone opens an app on a phone or another
 * machine via the LAN address (http://10.x.x.x:5105), keep API calls and links to
 * the other apps on that same host. Deployed URLs (anything that is not localhost)
 * are left alone. Ports stay as configured.
 */
export function followPageHost(url: string, pageHost?: string): string {
  const host = pageHost ?? (typeof globalThis.location === 'object' ? globalThis.location.hostname : '');
  if (!host) return url;
  let parsed: URL;
  try { parsed = new URL(url); } catch { return url; }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
  if (!local || parsed.hostname === host) return url;
  parsed.hostname = host;
  const out = parsed.toString();
  return url.endsWith('/') ? out : out.replace(/\/$/, '');
}
