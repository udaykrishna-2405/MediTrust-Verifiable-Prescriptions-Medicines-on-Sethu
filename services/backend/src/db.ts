/** Postgres access. One pool; tx() for atomic multi-step writes. Works with local Postgres and Supabase. */
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { config } from './config';

/** Supabase (direct db.<ref>.supabase.co or the pooler *.pooler.supabase.com) needs TLS. */
export function isSupabaseUrl(url: string): boolean {
  try { return /(^|\.)supabase\.(co|com)$/.test(new URL(url).hostname); } catch { return false; }
}

function sslOptions(url: string): pg.PoolConfig['ssl'] {
  const mode = config.DATABASE_SSL ?? (isSupabaseUrl(url) ? 'require' : 'off');
  if (mode === 'off') return false;
  if (mode === 'verify') {
    if (!config.DATABASE_CA_CERT) throw new Error('DATABASE_SSL=verify needs DATABASE_CA_CERT (path to the CA certificate)');
    return { ca: readFileSync(config.DATABASE_CA_CERT, 'utf8'), rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

/** sslmode in the URL would override our TLS options in node-pg, so TLS is set only through DATABASE_SSL. */
function withoutSslMode(url: string): string {
  try { const u = new URL(url); u.searchParams.delete('sslmode'); return u.toString(); } catch { return url; }
}

export const pool = new pg.Pool({
  connectionString: withoutSslMode(config.DATABASE_URL),
  ssl: sslOptions(config.DATABASE_URL),
  max: isSupabaseUrl(config.DATABASE_URL) ? 5 : 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});
pool.on('error', (e) => console.error('[db] idle client error:', e.message));

export type Q = <T extends pg.QueryResultRow = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

export const q: Q = async (text, params) => (await pool.query(text, params as unknown[])).rows;
export const one = async <T extends pg.QueryResultRow = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T | undefined> =>
  (await q<T>(text, params))[0];

export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn(async (text, params) => (await client.query(text, params as unknown[])).rows);
    await client.query('COMMIT');
    return r;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
