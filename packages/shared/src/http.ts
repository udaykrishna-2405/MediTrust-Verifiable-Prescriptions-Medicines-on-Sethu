/**
 * The one HTTP layer every app uses (through client.gen.ts). Do not call fetch() for
 * backend endpoints anywhere else.
 * - Adds the session token (Authorization: Bearer) on protected endpoints.
 * - Validates request bodies before sending and responses after receiving, against the
 *   same zod schemas the backend uses. A drift from the contract throws CONTRACT_MISMATCH
 *   instead of failing silently three screens later.
 * - Turns every error into MediTrustApiError with the contract's error code.
 */
import type { z } from 'zod';
import { ERROR_CODES, type ErrorCode } from './errors';

export interface ClientOptions {
  /** Backend origin, e.g. import.meta.env.VITE_API_BASE_URL = http://localhost:4000 (paths already start with /api). */
  baseUrl: string;
  /** Returns the current session token, or nothing when logged out. */
  getToken?: () => string | null | undefined;
  /** Called on 401 so the app can send the user to login. */
  onUnauthorized?: () => void;
  /** For tests. Defaults to globalThis.fetch. */
  fetchImpl?: typeof fetch;
}

/** Extra codes produced on the client side (not sent by the backend). */
export type ClientErrorCode = 'NETWORK_ERROR' | 'CONTRACT_MISMATCH' | 'UNKNOWN_ERROR';

export class MediTrustApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode | ClientErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'MediTrustApiError';
  }
}

interface RequestSpec<T extends z.ZodTypeAny | undefined> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  auth: boolean;
  body?: unknown;
  bodySchema?: z.ZodTypeAny;
  query?: Record<string, string | undefined>;
  responseSchema: T;
}

type Result<T> = T extends z.ZodTypeAny ? z.output<T> : void;

export async function request<T extends z.ZodTypeAny | undefined>(
  opts: ClientOptions,
  spec: RequestSpec<T>,
): Promise<Result<T>> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  let body = spec.body;
  if (spec.bodySchema) {
    const parsed = spec.bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new MediTrustApiError(0, 'CONTRACT_MISMATCH', `Request body for ${spec.method} ${spec.path} does not match the contract`, parsed.error.issues);
    }
    body = parsed.data;
  }
  const url = new URL(spec.path, opts.baseUrl.endsWith('/') ? opts.baseUrl : `${opts.baseUrl}/`);
  for (const [k, v] of Object.entries(spec.query ?? {})) if (v !== undefined) url.searchParams.set(k, v);

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (spec.auth) {
    const token = opts.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetchImpl(url.toString(), { method: spec.method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new MediTrustApiError(0, 'NETWORK_ERROR', 'Cannot reach the MediTrust server. Check your connection.', e);
  }

  if (res.status === 401) opts.onUnauthorized?.();
  const text = await res.text();
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }

  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } } | undefined)?.error;
    const code = err?.code && err.code in ERROR_CODES ? (err.code as ErrorCode) : 'UNKNOWN_ERROR';
    const message = err?.message ?? (code in ERROR_CODES ? ERROR_CODES[code as ErrorCode] : `Request failed (${res.status})`);
    throw new MediTrustApiError(res.status, code, message, json);
  }

  if (!spec.responseSchema) return undefined as Result<T>;
  const parsed = spec.responseSchema.safeParse(json);
  if (!parsed.success) {
    throw new MediTrustApiError(res.status, 'CONTRACT_MISMATCH', `Response of ${spec.method} ${spec.path} does not match the contract`, parsed.error.issues);
  }
  return parsed.data as Result<T>;
}

/** Human message for any error thrown by the client (for toasts and error banners). */
export function errorMessage(e: unknown): string {
  if (e instanceof MediTrustApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
