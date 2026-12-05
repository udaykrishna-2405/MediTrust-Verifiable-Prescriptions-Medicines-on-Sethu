/**
 * npm run go-live -w @meditrust/backend            — checks Sethu only (changes nothing)
 * npm run go-live -w @meditrust/backend -- --yes   — checks, then wipes the database and seeds it with live Sethu credentials
 *
 * Needs SETHU_MOCK=false, SETHU_API_BASE, SETHU_API_KEY and the DID_* values in .env. Prints no secrets.
 * Nothing is deleted unless every check passes.
 */
import { SCHEMA_IDS } from '@meditrust/shared';
import { config, sethuMode } from '../config';
import { pool, q } from '../db';
import { initDb } from './db-init';
import { sethu } from '../sethu';
import { seed } from '../seed';

const DIDS = { DID_REGULATOR: config.DID_REGULATOR, DID_DR_A: config.DID_DR_A, DID_DR_B: config.DID_DR_B, DID_LAB: config.DID_LAB,
  DID_PHARMACY_X: config.DID_PHARMACY_X, DID_PHARMACY_Y: config.DID_PHARMACY_Y, DID_PHARMACO: config.DID_PHARMACO };
const ISSUERS: [keyof typeof DIDS, string][] = [
  ['DID_REGULATOR', SCHEMA_IDS.healthId], ['DID_REGULATOR', SCHEMA_IDS.licence], ['DID_DR_A', SCHEMA_IDS.order],
  ['DID_LAB', SCHEMA_IDS.record], ['DID_PHARMACY_X', SCHEMA_IDS.record], ['DID_PHARMACO', SCHEMA_IDS.record], ['DID_PHARMACO', SCHEMA_IDS.batch],
];
const ok = (s: string) => /^\s*(active|approved)\b/i.test(s);

async function main() {
  let bad = 0;
  const say = (pass: boolean, line: string) => { if (!pass) bad++; console.log(`${pass ? '  ok ' : '  !! '} ${line}`); };
  console.log('Sethu');
  if (sethuMode !== 'live') { console.log('  !!  SETHU_MOCK is not false in .env — set SETHU_MOCK=false first.'); process.exit(1); }
  say(!!config.SETHU_API_BASE && !!config.SETHU_API_KEY, 'SETHU_API_BASE and SETHU_API_KEY are set');
  say(await sethu.health(), 'API reachable');
  for (const [k, did] of Object.entries(DIDS)) {
    if (!did) { say(false, `${k} missing in .env`); continue; }
    say(await sethu.resolveDid(did).then(() => true, () => false), `${k} resolves`);
  }
  for (const id of Object.values(SCHEMA_IDS)) {
    const s = await sethu.getSchemaStatus(id).then((r) => r.status, (e) => `error: ${e.message}`);
    say(ok(s), `schema ${id}: ${s}`);
  }
  for (const [k, schema] of ISSUERS) {
    const did = DIDS[k]; if (!did) continue;
    let s = await sethu.getIssuerStatus(did, schema).then((r) => r.status, () => 'none');
    if (!ok(s) && !/requested|pending/i.test(s)) {
      s = await sethu.requestIssuer({ issuer_did: did, schema_id: schema }).then((r) => `requested now (${r.status})`, (e) => `request failed: ${e.message}`);
    }
    say(ok(s), `${k.replace('DID_', '')} may issue ${schema}: ${s}`);
  }
  if (bad) {
    console.log(`\n${bad} check(s) failed. Nothing was changed in the database. Fix the above (issuer requests may need the operator's approval) and run again.`);
    process.exit(1);
  }
  if (!process.argv.includes('--yes')) { console.log('\nAll checks pass. Run again with -- --yes to wipe the database and seed live credentials.'); return; }

  console.log('\nWiping the database (test data) …');
  await initDb();
  const tables = (await q<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).map((t) => `"${t.tablename}"`);
  if (tables.length) await q(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE`);
  console.log('Seeding with live Sethu credentials (about a minute) …');
  await seed();
  console.log('\nDone. Start the apps with npm run dev:all — /api/health should say "sethuMode":"live".');
}
main().then(() => pool.end(), async (e) => { console.error('\ngo-live stopped:', e.message); await pool.end().catch(() => undefined); process.exit(1); });
