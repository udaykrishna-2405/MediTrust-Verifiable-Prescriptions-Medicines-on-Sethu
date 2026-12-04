import { sethuMode } from '../config';
import type { SethuClient } from './client';
import { LiveSethuClient } from './live';
import { MockSethuClient } from './mock';

/** The one Sethu client of this process (mock unless SETHU_MOCK=false). */
export const sethu: SethuClient = sethuMode === 'live' ? new LiveSethuClient() : new MockSethuClient();
export * from './client';
export { decodeCredential } from './sdjwt';
