/** Error from the API, or a local failure, with the code the screens act on. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSeconds: number | undefined;
  readonly currentVersion: number | undefined;

  constructor(
    code: string,
    message: string,
    status: number,
    extra: { retryAfterSeconds?: number; currentVersion?: number } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = extra.retryAfterSeconds;
    this.currentVersion = extra.currentVersion;
  }
}

/** Same origin: the page calls the API through /api of its own site. */
const API_BASE = '/api';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A response that does not have the expected shape is never used. */
export const invalidResponse = (what: string): ApiError =>
  new ApiError('INVALID_RESPONSE', `unexpected response: ${what}`, 200);

type RawResponse = { status: number; body: unknown; retryAfter: string | null };

const send = async (path: string, init: RequestInit): Promise<RawResponse> => {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('NETWORK', 'network failure', 0);
  }
  const text = await response.text();
  let body: unknown = undefined;
  if (text !== '') {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }
  return { status: response.status, body, retryAfter: response.headers.get('retry-after') };
};

type ErrorInfo = { code: string; message: string; currentVersion?: number };

/** The first GraphQL-style error: `{errors: [{message, extensions: {code}}]}`. */
const firstError = (body: unknown): ErrorInfo | undefined => {
  if (!isRecord(body) || !Array.isArray(body.errors)) {
    return undefined;
  }
  const first: unknown = body.errors[0];
  if (!isRecord(first)) {
    return undefined;
  }
  const extensions = isRecord(first.extensions) ? first.extensions : {};
  return {
    code: typeof extensions.code === 'string' ? extensions.code : 'UNKNOWN',
    message: typeof first.message === 'string' ? first.message : '',
    currentVersion: typeof extensions.currentVersion === 'number' ? extensions.currentVersion : undefined,
  };
};

const toApiError = (info: ErrorInfo, status: number, retryAfter: string | null): ApiError => {
  const seconds = retryAfter !== null && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
  return new ApiError(info.code, info.message, status, {
    retryAfterSeconds: seconds,
    currentVersion: info.currentVersion,
  });
};

/** Calls an endpoint outside GraphQL (/auth/*). Returns the parsed body on success. */
export const authRequest = async (
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown },
): Promise<RawResponse & { ok: true }> => {
  const { status, body, retryAfter } = await send(path, {
    method: init.method,
    headers:
      init.body === undefined ? { accept: 'application/json' } : { 'content-type': 'application/json', accept: 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const info = firstError(body);
  if (info) {
    throw toApiError(info, status, retryAfter);
  }
  if (status < 200 || status > 299) {
    throw new ApiError('HTTP_ERROR', `HTTP ${status}`, status);
  }
  return { status, body, retryAfter, ok: true };
};

/** Runs one GraphQL operation on /graphql and passes `data` to `parse`. */
export const graphql = async <T>(
  query: string,
  variables: Record<string, unknown>,
  parse: (data: unknown) => T,
): Promise<T> => {
  const { status, body, retryAfter } = await send('/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const info = firstError(body);
  if (info) {
    throw toApiError(info, status, retryAfter);
  }
  if (status !== 200) {
    throw new ApiError('HTTP_ERROR', `HTTP ${status}`, status);
  }
  if (!isRecord(body) || body.data === undefined || body.data === null) {
    throw invalidResponse('graphql data');
  }
  return parse(body.data);
};
