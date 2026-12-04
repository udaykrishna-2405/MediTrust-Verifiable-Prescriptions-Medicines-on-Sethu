/** Loads /schemas (JSON files + registry.json) — the definitions registered on Sethu. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SchemaDefinition } from './client';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../../../schemas');

export interface RegistryEntry {
  triangle: string; schemaId: string; name: string; version: string; credentialType: string; format: string;
  disclosable: string[]; file: string; revokeReasons: string[]; suspendReasons: string[];
}
export const registry: RegistryEntry[] = JSON.parse(readFileSync(join(dir, 'registry.json'), 'utf8')).schemas;

export function schemaDefinition(schemaId: string, authorDid: string): SchemaDefinition {
  const e = registry.find((r) => r.schemaId === schemaId);
  if (!e) throw new Error(`Unknown schema ${schemaId}`);
  const json = JSON.parse(readFileSync(join(dir, e.file), 'utf8'));
  delete json.$id;
  return { schema_id: e.schemaId, name: e.name, version: e.version, credential_type: e.credentialType, author_did: authorDid, json_schema: json, disclosable: e.disclosable };
}
export const credentialTypeOf = (schemaId: string): string => registry.find((r) => r.schemaId === schemaId)?.credentialType ?? 'VerifiableCredential';
