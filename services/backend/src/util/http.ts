/** Error format, validation and async route wrapper. Every error is { error: { code, message } }. */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { ERROR_CODES, type ErrorCode } from '@meditrust/shared';

export class ApiError extends Error {
  constructor(public status: number, public code: ErrorCode, message?: string, public detail?: unknown) {
    super(message ?? ERROR_CODES[code]);
  }
}
export const fail = (status: number, code: ErrorCode, message?: string, detail?: unknown): never => {
  throw new ApiError(status, code, message, detail);
};

export const ah = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res).catch(next); };

export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const r = schema.safeParse(data);
  if (!r.success) fail(400, 'VALIDATION_FAILED', 'Request failed validation', r.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })));
  return r.data as z.output<T>;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.detail ? { detail: err.detail } : {}) } });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'Body is not valid JSON' } });
    return;
  }
  // Never log request bodies: they can hold credentials or personal data.
  console.error('[backend] unexpected error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Try again.' } });
}
