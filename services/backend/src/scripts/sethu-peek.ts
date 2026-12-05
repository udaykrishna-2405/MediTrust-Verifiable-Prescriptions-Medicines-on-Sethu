/**
 * npm run sethu:peek -w @meditrust/backend -- asha@demo.meditrust
 * Shows the SHAPE of a patient's credentials as Sethu returns them, and which wallet fields fail the contract.
 * Prints field names and types only, never claim values or keys.
 */
import { VaultCredentialSchema } from '@meditrust/shared';
import { one, pool } from '../db';
import { decrypt, emailHash } from '../util/crypto';
import { decodeCredential, sethu } from '../sethu';
import { heldCredentials } from '../modules/vault';

const shape = (v: unknown): unknown => Array.isArray(v) ? `array(${v.length})` : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, shape(x)])) : typeof v === 'number' ? `number(${String(v).length} digits)` : typeof v;

async function peekAsset(id: string) {
  console.log(`Asset ${id} (${sethu.mode})`);
  const show = (v: unknown) => JSON.stringify(v, (k, x) => (typeof x === 'string' && x.length > 80 ? `${x.slice(0, 40)}…` : x), 2);
  for (const [name, fn] of [['GET asset', () => sethu.getAsset(id)], ['GET history', () => sethu.getAssetHistory(id)], ['GET proof-bundle', () => sethu.getAssetProofBundle(id)]] as const) {
    try { console.log(`\n${name}:\n${show(await fn())}`); } catch (e) { console.log(`\n${name}: ERROR ${(e as Error).message}`); }
  }
}

async function main() {
  const ai = process.argv.indexOf('--asset');
  if (ai > 0) return peekAsset(process.argv[ai + 1]);
  const email = process.argv[2] ?? 'asha@demo.meditrust';
  const a = await one<{ did: string; display_name_enc: Buffer }>('SELECT did, display_name_enc FROM accounts WHERE email_hash = $1', [emailHash(email)]);
  if (!a) throw new Error(`No account ${email}`);
  console.log(`Patient ${decrypt(a.display_name_enc).toString('utf8')} (${sethu.mode})`);
  const list = await sethu.listCredentials('held', a.did);
  console.log(`Sethu lists ${list.length} held credential(s). First item fields:`, shape({ ...list[0], credential: '…' }));
  if (list[0]) { const d = decodeCredential(list[0].credential); console.log('Decoded payload shape:', shape({ ...d.payload, _sd: undefined })); console.log('schemaId', d.schemaId, '| issuer', d.issuer ? 'found' : 'MISSING'); }
  for (const c of await heldCredentials(a.did)) {
    const r = VaultCredentialSchema.safeParse(c);
    console.log(`${c.schemaId || '(no schema)'}: ${r.success ? 'ok' : r.error.issues.map((i) => `${i.path.join('.')} — ${i.message}`).join('; ')}`);
  }
}
main().then(() => pool.end(), async (e) => { console.error(e.message); await pool.end(); process.exit(1); });
