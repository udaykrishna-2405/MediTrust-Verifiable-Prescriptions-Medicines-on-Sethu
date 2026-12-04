/** npm run db:check — confirms the database in DATABASE_URL is reachable and ready. Prints no secrets. */
import { config } from '../config';
import { isSupabaseUrl, one, pool, q } from '../db';

async function main() {
  const host = new URL(config.DATABASE_URL).hostname;
  const v = await one<{ version: string; ssl: boolean | null }>(
    "SELECT version(), (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS ssl");
  const tables = await q<{ n: string }>("SELECT count(*)::text AS n FROM information_schema.tables WHERE table_schema = 'public'");
  const rls = await q<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity");
  const accounts = await one<{ n: string }>("SELECT count(*)::text AS n FROM accounts").catch(() => undefined);
  console.log(`Host:      ${host}${isSupabaseUrl(config.DATABASE_URL) ? ' (Supabase)' : ''}`);
  console.log(`Server:    ${v?.version.split(' on ')[0]}`);
  console.log(`TLS:       ${v?.ssl ? 'on' : 'off'}`);
  console.log(`Tables:    ${tables[0].n} in public${accounts ? `, ${accounts.n} accounts` : ' (run npm run db:init, then npm run seed)'}`);
  console.log(`RLS:       ${rls.length ? `OFF on ${rls.map((r) => r.tablename).join(', ')}` : 'on for every table'}`);
  await pool.end();
}
main().catch(async (e) => { console.error('Database check failed:', e.message); await pool.end().catch(() => undefined); process.exit(1); });
