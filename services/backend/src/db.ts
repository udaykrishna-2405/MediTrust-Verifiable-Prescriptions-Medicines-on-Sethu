/** Postgres access. One pool; tx() for atomic multi-step writes. */
import pg from 'pg';
import { config } from './config';

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 });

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
