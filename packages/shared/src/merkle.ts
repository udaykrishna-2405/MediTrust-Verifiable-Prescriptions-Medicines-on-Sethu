/**
 * Pack serial Merkle trees (docs/06 §5, decision 004). Owner: M4. M3 uses verifyProof read-only.
 * leaf = sha256("mt-pack:" + batchNo + ":" + serial)
 * node = sha256(leftHex + rightHex); an odd node pairs with itself.
 * proof = ["L:<hex>" | "R:<hex>", ...] from leaf level upward.
 */

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

// Pure-JS SHA-256: same result as WebCrypto, but also works on plain-http LAN addresses.
async function sha256Hex(text: string): Promise<string> {
  return bytesToHex(sha256(new TextEncoder().encode(text)));
}

export const serialFor = (batchNo: string, index: number): string =>
  `${batchNo}-${String(index).padStart(6, '0')}`;

export const leafHash = (batchNo: string, serial: string): Promise<string> =>
  sha256Hex(`mt-pack:${batchNo}:${serial}`);

/** Build every level of the tree; levels[0] = leaves, last level = [root]. */
export async function buildTree(leaves: string[]): Promise<string[][]> {
  if (leaves.length === 0) throw new Error('Empty tree');
  const levels: string[][] = [leaves];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i];
      next.push(await sha256Hex(left + right));
    }
    levels.push(next);
  }
  return levels;
}

export const rootOf = (levels: string[][]): string => levels[levels.length - 1][0];

export function proofFor(levels: string[][], index: number): string[] {
  const proof: string[] = [];
  let i = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l];
    const isRight = i % 2 === 1;
    const siblingIndex = isRight ? i - 1 : Math.min(i + 1, level.length - 1);
    proof.push(`${isRight ? 'L' : 'R'}:${level[siblingIndex]}`);
    i = Math.floor(i / 2);
  }
  return proof;
}

export async function verifyProof(leaf: string, proof: string[], root: string): Promise<boolean> {
  let hash = leaf;
  for (const step of proof) {
    const [side, sibling] = step.split(':');
    if ((side !== 'L' && side !== 'R') || !sibling) return false;
    hash = side === 'L' ? await sha256Hex(sibling + hash) : await sha256Hex(hash + sibling);
  }
  return hash === root;
}
