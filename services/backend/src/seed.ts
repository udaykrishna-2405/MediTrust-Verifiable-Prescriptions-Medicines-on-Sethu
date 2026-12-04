/**
 * Demo seed from demo/fixtures.json. Usage: npm run seed -w @meditrust/backend [-- --reset]
 *
 * Mock Sethu (default): creates DIDs, registers the 5 schemas, approves issuers, issues licences,
 *   health ID cards, batches and dispatches — no quota used. --reset wipes the database first.
 * Live Sethu (SETHU_MOCK=false): never creates staff DIDs or schemas. It reuses DID_* from .env,
 *   checks that schemas and issuer approvals are active (scripts/sethu-bootstrap.md), then issues
 *   the demo credentials ONCE. Patient DIDs (2) are created by sign-up, as in production.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_IDS } from '@meditrust/shared';
import { config, sethuMode } from './config';
import { one, pool, q } from './db';
import { initDb } from './scripts/db-init';
import { sethu } from './sethu';
import { schemaDefinition } from './sethu/schemas';
import { emailHash, encrypt, hashPassword } from './util/crypto';
import { issueLicence } from './modules/licences';
import { issueHealthId } from './modules/healthid';
import { createBatch, dispatchBatch } from './modules/batches';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixtures = JSON.parse(readFileSync(join(root, 'demo/fixtures.json'), 'utf8'));
const PW: string = fixtures.defaultPassword;

interface StaffFixture { role: string; email: string; displayName: string; didEnv: string; licence: (Record<string, string> & { licenceType: string; holderName: string }) | null }

export async function seed(opts: { reset?: boolean; quiet?: boolean } = {}): Promise<void> {
  const log = (m: string) => { if (!opts.quiet) console.log(m); };
  await initDb();
  if (opts.reset) {
    if (sethuMode === 'live') throw new Error('--reset is only allowed with SETHU_MOCK=true');
    const tables = (await q<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).map((t) => `"${t.tablename}"`);
    await q(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE`);
    log('Database reset.');
  }
  if (await one(`SELECT 1 FROM accounts WHERE role = 'regulator'`)) { log('Already seeded — nothing to do (use --reset in mock mode).'); return; }

  // 1. DIDs
  const staff: StaffFixture[] = fixtures.staff;
  const dids: Record<string, string> = {};
  for (const s of staff) {
    if (sethuMode === 'live') {
      const v = (config as unknown as Record<string, string | undefined>)[s.didEnv];
      if (!v) throw new Error(`${s.didEnv} is missing in .env — run the bootstrap first (scripts/sethu-bootstrap.md)`);
      dids[s.didEnv] = v;
    } else {
      const subject = s.role === 'doctor' ? 'Human' : 'Organization';
      dids[s.didEnv] = (await sethu.createDid({ subject_type: subject, label: s.licence?.holderName ?? s.displayName, role: s.role === 'pharmacist' && !s.licence ? 'holder' : 'issuer' })).did;
    }
  }
  const did = (env: string) => dids[env];
  log(`DIDs ready (${Object.keys(dids).length}).`);

  // 2. Schemas and issuer approvals
  const issuers: [string, string][] = [
    ['DID_REGULATOR', SCHEMA_IDS.healthId], ['DID_REGULATOR', SCHEMA_IDS.licence],
    ['DID_DR_A', SCHEMA_IDS.order], ['DID_DR_B', SCHEMA_IDS.order],
    ['DID_LAB', SCHEMA_IDS.record], ['DID_PHARMACY_X', SCHEMA_IDS.record], ['DID_PHARMACO', SCHEMA_IDS.record],
    ['DID_PHARMACO', SCHEMA_IDS.batch],
  ];
  const authors: Record<string, string> = { [SCHEMA_IDS.healthId]: 'DID_REGULATOR', [SCHEMA_IDS.licence]: 'DID_REGULATOR', [SCHEMA_IDS.order]: 'DID_DR_A', [SCHEMA_IDS.record]: 'DID_LAB', [SCHEMA_IDS.batch]: 'DID_PHARMACO' };
  if (sethuMode === 'mock') {
    for (const [id, author] of Object.entries(authors)) await sethu.registerSchema(schemaDefinition(id, did(author)));
    for (const [env, sid] of issuers) await sethu.requestIssuer({ issuer_did: did(env), schema_id: sid });
  } else {
    for (const id of Object.keys(authors)) {
      const st = await sethu.getSchemaStatus(id).catch(() => ({ status: 'missing' }));
      if (st.status !== 'active') throw new Error(`Schema ${id} is ${st.status} on Sethu — register it and ask an organiser to approve it`);
    }
    for (const [env, sid] of issuers) {
      if (env === 'DID_DR_B') continue; // holder only in live (5 issuer DIDs quota)
      const st = await sethu.getIssuerStatus(did(env), sid).catch(() => ({ status: 'missing' }));
      if (st.status !== 'Approved') throw new Error(`${env} is not an approved issuer of ${sid} (status ${st.status})`);
    }
  }
  log('Schemas and issuer approvals ready.');

  // 3. Staff accounts
  for (const s of staff) {
    const org = s.role === 'doctor' || s.role === 'regulator' ? null : (s.licence?.holderName ?? s.displayName.replace(/ Counter$| QA$/, ''));
    await q(`INSERT INTO accounts (role, email_hash, password_hash, display_name, did, org_name, passkey_required) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [s.role, emailHash(s.email), hashPassword(PW), s.displayName, did(s.didEnv), s.role === 'regulator' ? 'TN Health Regulator (demo)' : org, s.role === 'doctor' || s.role === 'regulator']);
  }
  log(`Staff accounts: ${staff.map((s) => s.email).join(', ')} (password ${PW}).`);

  // 4. Licences (T1)
  const reg = did('DID_REGULATOR');
  for (const s of staff) {
    if (!s.licence) continue;
    const l = s.licence;
    await issueLicence(reg, {
      holderDid: did(s.didEnv), licenceType: l.licenceType, holderName: l.holderName, licenceNo: l.licenceNo, authority: l.authority,
      ...(l.qualification ? { qualification: l.qualification } : {}), ...(l.specialty ? { specialty: l.specialty } : {}),
      ...(l.address ? { address: l.address } : {}), ...(l.gstin ? { gstin: l.gstin } : {}), validUntil: l.validUntil,
    });
  }
  log('Licences issued (Pharmacy Y deliberately has none).');

  // 5. Patients + health ID cards (T0)
  for (const p of fixtures.patients as { email: string; name: string; yearOfBirth: number; gender: string; bloodGroup: string; emergencyContact: string }[]) {
    const { did: pdid } = await sethu.createDid({ subject_type: 'Human', label: 'patient', role: 'holder' });
    await q(`INSERT INTO accounts (role, email_hash, password_hash, display_name_enc, did) VALUES ('patient',$1,$2,$3,$4)`, [emailHash(p.email), hashPassword(PW), encrypt(p.name), pdid]);
    await issueHealthId({ patientDid: pdid, name: p.name, yearOfBirth: p.yearOfBirth, gender: p.gender, bloodGroup: p.bloodGroup, emergencyContact: p.emergencyContact });
  }
  log(`Patients: ${fixtures.patients.map((p: { email: string }) => p.email).join(', ')}.`);

  // 6. Batches (T4) and dispatch to Pharmacy X (with invoices)
  const maker = did('DID_PHARMACO');
  for (const b of fixtures.batches) await createBatch(maker, b);
  for (const d of fixtures.dispatches as { batchNo: string; quantity: number; unitPrice: string }[]) {
    await dispatchBatch(maker, d.batchNo, { pharmacyDid: did('DID_PHARMACY_X'), quantity: d.quantity, unitPrice: d.unitPrice });
  }
  log(`Batches ${fixtures.batches.map((b: { batchNo: string }) => b.batchNo).join(', ')} made and sent to Pharmacy X.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  seed({ reset: process.argv.includes('--reset') })
    .then(() => { console.log('Seed done.'); return pool.end(); })
    .catch((e) => { console.error('Seed failed:', e.message); process.exit(1); });
}
