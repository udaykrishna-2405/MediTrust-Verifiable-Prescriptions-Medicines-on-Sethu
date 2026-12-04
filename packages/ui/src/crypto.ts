import { gcm } from '@noble/ciphers/aes.js';
import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

/** Decrypt a lab report: blob = iv(12) ‖ ciphertext ‖ tag(16), AES-256-GCM, key base64url. Checks sha256 first. */
export async function decryptReport(ciphertextBase64: string, keyB64u: string, sha256: string): Promise<Blob> {
  // Pure-JS AES-256-GCM and SHA-256 (@noble): browsers hide crypto.subtle on plain-http addresses
  // other than localhost (e.g. a phone opening the vault over the LAN), so WebCrypto is not used.
  const blob = Uint8Array.from(atob(ciphertextBase64), (ch) => ch.charCodeAt(0));
  const hex = bytesToHex(nobleSha256(blob));
  if (hex !== sha256.replace(/^0x/, '')) throw new Error('This report file does not match the hash the lab signed. Do not trust it.');
  const b64 = keyB64u.replace(/-/g, '+').replace(/_/g, '/');
  const raw = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
  if (raw.length !== 32) throw new Error('This report key is damaged. Ask the lab to issue the report again.');
  let plain: Uint8Array;
  try { plain = gcm(raw, blob.slice(0, 12)).decrypt(blob.slice(12)); }
  catch { throw new Error('This report could not be decrypted with the key from your vault. Ask the lab to issue it again.'); }
  return new Blob([plain as BlobPart], { type: 'application/pdf' });
}
