import { config, sethuMode } from './config';
import { createApp } from './app';
import { initDb } from './scripts/db-init';
import { q } from './db';

await initDb();
// Housekeeping: expire short-lived rows and drop old presentation results (no long-term health data).
setInterval(() => {
  q(`DELETE FROM pending_logins WHERE expires_at < now()`).catch(() => undefined);
  q(`DELETE FROM sessions WHERE expires_at < now()`).catch(() => undefined);
  q(`DELETE FROM order_drafts WHERE expires_at < now() - interval '1 hour'`).catch(() => undefined);
  q(`UPDATE presentation_requests SET result_enc = NULL WHERE result_enc IS NOT NULL AND created_at < now() - interval '24 hours'`).catch(() => undefined);
}, 60_000).unref();

createApp().listen(config.PORT, () => {
  console.log(`MediTrust backend on http://localhost:${config.PORT} · Sethu ${sethuMode}${sethuMode === 'mock' ? ' (no quota used)' : ''}`);
});
