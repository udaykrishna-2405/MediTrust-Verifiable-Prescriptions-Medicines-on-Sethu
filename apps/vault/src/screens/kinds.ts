import { SCHEMA_IDS, type VaultCredential } from '@meditrust/shared';

export type Kind = 'healthId' | 'order' | 'report' | 'receipt' | 'licence' | 'other';
export function kindOf(c: VaultCredential): Kind {
  if (c.schemaId === SCHEMA_IDS.healthId) return 'healthId';
  if (c.schemaId === SCHEMA_IDS.order) return 'order';
  if (c.schemaId === SCHEMA_IDS.record) return c.claims.record_type === 'test_report' ? 'report' : 'receipt';
  if (c.schemaId === SCHEMA_IDS.licence) return 'licence';
  return 'other';
}
export const KIND_TITLE: Record<Kind, string> = { healthId: 'Health ID', order: 'Doctor orders', report: 'Lab reports', receipt: 'Receipts', licence: 'Licences', other: 'Other' };

export function titleOf(c: VaultCredential): string {
  const k = c.claims;
  switch (kindOf(c)) {
    case 'healthId': return `Health ID · ${String(k.health_id ?? '')}`;
    case 'order': return k.order_type === 'test' ? `Tests: ${(k.tests as string[] | undefined)?.join(', ') ?? ''}` : `${String(k.drug_generic ?? 'Medicine')} ${String(k.strength ?? '')}`;
    case 'report': return `Report: ${(k.tests as string[] | undefined)?.join(', ') ?? 'test'}`;
    case 'receipt': return `Receipt · ₹${String(k.total_amount ?? '—')}`;
    default: return c.credentialType;
  }
}

/** Decrypt a lab report: blob = iv(12) ‖ ciphertext ‖ tag(16), AES-256-GCM, key base64url. Checks sha256 first. */
export async function decryptReport(ciphertextBase64: string, keyB64u: string, sha256: string): Promise<Blob> {
  const blob = Uint8Array.from(atob(ciphertextBase64), (ch) => ch.charCodeAt(0));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', blob));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== sha256.replace(/^0x/, '')) throw new Error('This report file does not match the hash the lab signed. Do not trust it.');
  const b64 = keyB64u.replace(/-/g, '+').replace(/_/g, '/');
  const raw = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: blob.slice(0, 12) }, key, blob.slice(12));
  return new Blob([plain], { type: 'application/pdf' });
}
