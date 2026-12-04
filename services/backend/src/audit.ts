/** Tamper-evident audit log: hash = sha256(prev_hash || event || payload_hash). No personal data. */
import { pool, q } from './db';
import { canonical, sha256Hex } from './util/crypto';

const GENESIS = '0'.repeat(64);

export async function audit(event: string, payload: Record<string, unknown>): Promise<void> {
  const payloadHash = sha256Hex(canonical(payload));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(424242)');
    const prev = (await client.query('SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1')).rows[0]?.hash ?? GENESIS;
    const hash = sha256Hex(prev + event + payloadHash);
    await client.query('INSERT INTO audit_log (event, payload_hash, prev_hash, hash) VALUES ($1,$2,$3,$4)', [event, payloadHash, prev, hash]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function verifyAudit(): Promise<{ ok: boolean; length: number; brokenAtSeq?: number }> {
  const rows = await q<{ seq: string; event: string; payload_hash: string; prev_hash: string; hash: string }>('SELECT seq, event, payload_hash, prev_hash, hash FROM audit_log ORDER BY seq');
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev || sha256Hex(prev + r.event + r.payload_hash) !== r.hash) return { ok: false, length: rows.length, brokenAtSeq: Number(r.seq) };
    prev = r.hash;
  }
  return { ok: true, length: rows.length };
}
