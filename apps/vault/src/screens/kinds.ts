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

export { decryptReport } from '@meditrust/ui';

/** What the patient should read for a credential's state. Used-up orders are revoked on Sethu, but for the
 * patient they are "Completed" (tests) or "Used up" (medicine), not "Revoked". */
export function stateOf(c: VaultCredential): { status: string; label: string; detail?: string } {
  if (kindOf(c) === 'order' && c.orderState) {
    const test = c.claims.order_type === 'test';
    switch (c.orderState) {
      case 'used_up': return { status: test ? 'verified' : 'used_up', label: test ? 'Completed' : 'Used up', detail: test ? 'The lab has issued your report — find it under Lab reports.' : 'All the medicine on this prescription has been given. Please visit your doctor for a new prescription if you need more.' };
      case 'cancelled': return { status: 'revoked', label: 'Cancelled', detail: 'Your doctor cancelled this order. It cannot be used.' };
      case 'expired': return { status: 'expired', label: 'Expired', detail: 'This order is past its validity date.' };
      case 'partly_filled': return { status: 'active', label: 'Partly given' };
      default: return { status: 'active', label: 'Valid' };
    }
  }
  const st = c.status ?? 'active';
  return { status: st, label: st === 'revoked' ? 'Withdrawn' : st === 'suspended' ? 'On hold' : 'Valid', ...(st !== 'active' ? { detail: 'The issuer withdrew or paused this.' } : {}) };
}
