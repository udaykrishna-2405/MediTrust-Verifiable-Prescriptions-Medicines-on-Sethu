/** Express app (no listen) — used by index.ts and the tests. */
import express from 'express';
import cors from 'cors';
import { CONTRACT_VERSION } from '@meditrust/shared';
import { corsOrigins, sethuMode } from './config';
import { authErrors, authRouter } from './auth';
import { errorHandler } from './util/http';
import { licencesRouter } from './modules/licences';
import { ordersRouter } from './modules/orders';
import { presentationsRouter } from './modules/presentations';
import { fulfilmentRouter } from './modules/fulfilment';
import { lifecycleRouter } from './modules/lifecycle';
import { batchesRouter } from './modules/batches';
import { vaultRouter } from './modules/vault';
import { doctorsRouter } from './modules/doctors';
import { regulatorRouter } from './modules/regulator';
import { filesRouter } from './modules/files';
import { recordsRouter } from './modules/records';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || corsOrigins.includes(origin) || /^https:\/\/[a-z0-9-]+\.(trycloudflare\.com|ngrok-free\.app)$/.test(origin)), credentials: false }));
  app.use(express.json({ limit: '3mb' }));
  app.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });

  app.get('/api/health', (_req, res) => { res.json({ status: 'ok', sethuMode, version: CONTRACT_VERSION }); });
  for (const r of [authRouter, licencesRouter, ordersRouter, presentationsRouter, fulfilmentRouter, lifecycleRouter, batchesRouter, vaultRouter, doctorsRouter, regulatorRouter, filesRouter, recordsRouter]) app.use(r);
  app.use((_req, res) => { res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No such endpoint' } }); });
  app.use(authErrors);
  app.use(errorHandler);
  return app;
}
