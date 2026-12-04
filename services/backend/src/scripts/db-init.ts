/** Creates the tables (idempotent). Usage: npm run db:init -w @meditrust/backend */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool } from '../db';

export async function initDb(): Promise<void> {
  const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../db/schema.sql'), 'utf8');
  await pool.query(sql);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  initDb().then(() => { console.log('Database ready'); return pool.end(); }).catch((e) => { console.error(e.message); process.exit(1); });
}
