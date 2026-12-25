import { ApiError } from '../api/client';
import type { IdempotencyKeys } from './keys';

export type WriteResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

export const codeOf = (error: unknown): string => (error instanceof ApiError ? error.code : '');

/**
 * Sends a write. One automatic resend for COMMIT_UNCONFIRMED (same key), and
 * one with a new key for IDEMPOTENCY_KEY_REUSED. After a failure the key is
 * kept, so the same request sent again by the user is not done twice.
 */
export const runWrite = async <T>(
  keys: IdempotencyKeys,
  request: unknown,
  send: (key: string) => Promise<T>,
): Promise<WriteResult<T>> => {
  const attempt = async (key: string): Promise<WriteResult<T>> => {
    try {
      const value = await send(key);
      keys.clear();
      return { ok: true, value };
    } catch (error) {
      return { ok: false, error };
    }
  };
  const key = keys.keyFor(request);
  const first = await attempt(key);
  if (first.ok) {
    return first;
  }
  switch (codeOf(first.error)) {
    case 'COMMIT_UNCONFIRMED':
      return attempt(key);
    case 'IDEMPOTENCY_KEY_REUSED':
      return attempt(keys.renew(request));
    default:
      return first;
  }
};
