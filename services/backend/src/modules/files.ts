/** Encrypted file storage in Postgres (replaces IPFS). The credential carries ref + sha256. */
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { one, q } from '../db';
import { requireAuth } from '../auth';
import { ah, fail } from '../util/http';
import { b64u, encrypt, sha256Hex } from '../util/crypto';
import { resultOf, type RequestRow } from './presentations';

/** Encrypts with `key` (random if not given) and stores. Returns ref, sha256 of ciphertext, key. */
export async function storeFile(ownerDid: string, mediaType: string, data: Buffer, key = randomBytes(32)) {
  const ciphertext = encrypt(data, key);
  const ref = `file_${b64u(randomBytes(12))}`;
  const sha256 = sha256Hex(ciphertext);
  await q('INSERT INTO files (ref, owner_did, media_type, sha256, ciphertext) VALUES ($1,$2,$3,$4,$5)', [ref, ownerDid, mediaType, sha256, ciphertext]);
  return { ref, sha256, key };
}

export const filesRouter = Router();
filesRouter.get('/api/files/:ref', requireAuth(), ah(async (req, res) => {
  const f = await one<{ ref: string; owner_did: string; sha256: string; media_type: string; ciphertext: Buffer }>('SELECT * FROM files WHERE ref = $1', [req.params.ref]);
  if (!f) fail(404, 'FILE_NOT_FOUND');
  // Only the patient the file belongs to, or the organisation whose record points at it.
  const me = req.account!;
  const issuer = await one('SELECT 1 FROM records WHERE report_ref = $1 AND issuer_did = $2', [f!.ref, me.did]);
  // ...or a doctor the patient shared that lab report with (a verified report-to-doctor request).
  const shared = f!.owner_did === me.did || issuer ? true
    : (await q<RequestRow>(`SELECT * FROM presentation_requests WHERE verifier_account = $1 AND purpose = 'report-to-doctor' AND status = 'verified' ORDER BY created_at DESC LIMIT 100`, [me.id]))
      .some((r) => resultOf(r)?.report?.ref === f!.ref);
  if (!shared) fail(404, 'FILE_NOT_FOUND');
  res.json({ ref: f!.ref, sha256: f!.sha256, mediaType: f!.media_type, ciphertextBase64: f!.ciphertext.toString('base64') });
}));
