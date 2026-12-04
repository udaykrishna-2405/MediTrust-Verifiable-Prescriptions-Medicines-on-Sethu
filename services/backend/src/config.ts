/** Environment, parsed once. See .env.example. Secrets never leave this process. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

// Load .env from the backend folder or the repo root. Variables already set (CI, tests, hosting) win.
for (const f of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
  if (existsSync(f)) { process.loadEnvFile(f); break; }
}

const Env = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().default('postgres://meditrust:meditrust@localhost:5432/meditrust'),
  /** off | require (encrypted, server cert not checked) | verify (checked against DATABASE_CA_CERT). Default: require for Supabase hosts, off otherwise. */
  DATABASE_SSL: z.enum(['off', 'require', 'verify']).optional(),
  /** Path to the server CA certificate (Supabase: Project Settings → Database → SSL certificate). */
  DATABASE_CA_CERT: z.string().optional(),
  /** 32+ random characters. Encrypts drafts, presentation results, files and patient names at rest. */
  SERVER_SECRET: z.string().min(16).default('dev-only-change-me-0123456789abcdef'),
  EMAIL_PEPPER: z.string().min(8).default('dev-only-pepper'),
  CORS_ORIGINS: z.string().default('http://localhost:5101,http://localhost:5102,http://localhost:5103,http://localhost:5104,http://localhost:5105,http://localhost:5106'),
  /** WebAuthn relying party. localhost in development; your parent domain in production. */
  WEBAUTHN_RP_ID: z.string().default('localhost'),
  WEBAUTHN_RP_NAME: z.string().default('MediTrust'),
  VERIFY_WEB_URL: z.string().default('http://localhost:5105'),
  /** Public URL of this backend, put inside request QR codes. */
  PUBLIC_API_URL: z.string().default('http://localhost:4000'),
  SETHU_MOCK: z.enum(['true', 'false']).default('true'),
  SETHU_API_BASE: z.string().optional(),
  SETHU_API_KEY: z.string().optional(),
  SETHU_MAX_RPM: z.coerce.number().default(55),
  // Live mode only: DIDs created once by the bootstrap (scripts/sethu-bootstrap.md)
  DID_REGULATOR: z.string().optional(),
  DID_DR_A: z.string().optional(),
  DID_DR_B: z.string().optional(),
  DID_LAB: z.string().optional(),
  DID_PHARMACY_X: z.string().optional(),
  DID_PHARMACY_Y: z.string().optional(),
  DID_PHARMACO: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

// Older Node versions keep "   # comment" as the value of an empty line in .env: treat those (and empty strings) as unset.
const cleaned = Object.fromEntries(Object.entries(process.env)
  .map(([k, v]) => [k, v?.replace(/\s+#.*$/, '').trim()])
  .filter(([, v]) => v !== '' && !String(v).startsWith('#')));
export const config = Env.parse(cleaned);
export const sethuMode: 'live' | 'mock' = config.SETHU_MOCK === 'true' ? 'mock' : 'live';
export const corsOrigins = config.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);

if (sethuMode === 'live' && (!config.SETHU_API_BASE || !config.SETHU_API_KEY)) {
  throw new Error('SETHU_MOCK=false needs SETHU_API_BASE and SETHU_API_KEY (from the Sethu Team Guide) in the backend .env');
}
if (process.env.NODE_ENV === 'production' && config.SERVER_SECRET.startsWith('dev-only')) {
  throw new Error('Set SERVER_SECRET in production');
}
