import { sethuMode } from '../config';
import type { SethuClient } from './client';
import { LiveSethuClient } from './live';
import { MockSethuClient } from './mock';

/** The one Sethu client of this process (mock unless SETHU_MOCK=false). */
export const sethu: SethuClient = sethuMode === 'live' ? new LiveSethuClient() : new MockSethuClient();
export * from './client';
export { decodeCredential } from './sdjwt';

/**
 * A patient's holder DID. Sethu needs a unique label per team, and labels are public, so they carry no
 * personal data: "patient-" plus a short code. If the label is already ours (a re-run), the same DID is reused.
 */
export async function createPatientDid(code: string): Promise<string> {
  try {
    return (await sethu.createDid({ subject_type: 'Human', label: `patient-${code}`, role: 'holder' })).did;
  } catch (e) {
    const taken = /already used by (did:sethu:[0-9a-z]+)/i.exec((e as Error).message);
    if (taken) return taken[1];
    throw e;
  }
}
