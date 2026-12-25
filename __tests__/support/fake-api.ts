import { vi } from 'vitest';

/** A fetch stand-in that answers like the books API (docs/books-app.md). Used by the screen tests. */

export const SHA = '0123456789abcdef0123456789abcdef01234567';
export const PASSWORD = 'correct-password-123';
export const EMAIL = 'user@example.com';

export type Row = {
  id: string;
  title: string;
  author: string | null;
  isbn: string | null;
  note: string | null;
  borrowerName: string | null;
  dueOn: string | null;
  ownerCloud: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type Call = { url: string; method: string; op: string | null; variables: Record<string, unknown> | null; body: unknown };

export const bookRow = (overrides: Partial<Row> & { id: string; title: string }): Row => ({
  author: null,
  isbn: null,
  note: null,
  borrowerName: null,
  dueOn: null,
  ownerCloud: 'aws',
  version: 1,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...overrides,
});

export const jsonReply = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
  });

const gqlError = (code: string, message = code, extensions: Record<string, unknown> = {}) => ({
  data: null,
  errors: [{ message, extensions: { code, ...extensions } }],
});

export class FakeApi {
  books = new Map<string, Row>();
  /** Whether a session cookie exists. */
  loggedIn = false;
  userId = '00000000-0000-4000-8000-000000000001';
  userName = 'Example User';
  calls: Call[] = [];
  /** Queued failures per operation name (or auth path). Each entry is used once. */
  failures: Array<{ op: string; status?: number; code: string; extensions?: Record<string, unknown>; retryAfter?: string }> = [];
  /** Pending answers to hold back (for out-of-order tests): op name → resolver. */
  gates: Array<{ op: string; release: Promise<void> }> = [];
  /** Answers of the list query can be delayed by the test. */
  listDelayMs = 0;
  private nextId = 1;
  ownerCloudName = 'aws';

  fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const query = (body as { query?: string } | undefined)?.query;
    const op = query ? (/(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? null) : null;
    const variables = ((body as { variables?: Record<string, unknown> } | undefined)?.variables) ?? null;
    this.calls.push({ url, method, op: op ?? url.replace(/^\/api/, ''), variables, body });
    return this.answer(url, method, op, variables, body);
  });

  /** Queues one failure for the next call of this operation (or auth path, e.g. `auth/login`). */
  fail(op: string, code: string, extra: { status?: number; extensions?: Record<string, unknown>; retryAfter?: string } = {}): void {
    this.failures.push({ op, code, ...extra });
  }

  /** Puts a book in the database with the given version. */
  seed(overrides: Partial<Row> & { title: string }): Row {
    const id = `00000000-0000-4000-8000-${String(this.nextId++).padStart(12, '0')}`;
    const row = bookRow({ id, ...overrides });
    this.books.set(id, row);
    return row;
  }

  callsFor(op: string): Call[] {
    return this.calls.filter((c) => c.op === op);
  }

  private async answer(url: string, method: string, op: string | null, variables: Record<string, unknown> | null, body: unknown): Promise<Response> {
    const path = url.replace(/^\/api/, '');
    if (path === '/version.json') {
      return jsonReply(200, { commit: SHA, node: 'v22.24.0' });
    }
    if (path === '/healthz') {
      return jsonReply(200, { status: 'ok', cloud: this.ownerCloudName, version: '1.2.3' });
    }
    const key = op ?? path;
    const failure = this.takeFailure(key);
    if (failure) {
      if (failure.status !== undefined && !failure.code.startsWith('GQL')) {
        return jsonReply(failure.status, { errors: [{ message: failure.code, extensions: { code: failure.code, ...failure.extensions } }] }, failure.retryAfter ? { 'retry-after': failure.retryAfter } : {});
      }
      const status = failure.status ?? 200;
      return jsonReply(status, gqlError(failure.code, failure.code, failure.extensions ?? {}), failure.retryAfter ? { 'retry-after': failure.retryAfter } : {});
    }
    if (path === '/auth/login' && method === 'POST') {
      const creds = body as { email?: string; password?: string };
      if (creds.email === EMAIL && creds.password === PASSWORD) {
        this.loggedIn = true;
        return jsonReply(200, { user: { id: this.userId, email: EMAIL, displayName: this.userName } }, { 'set-cookie': '__Host-session=x; Path=/; HttpOnly; Secure; SameSite=Strict' });
      }
      return jsonReply(401, { errors: [{ message: 'Invalid email or password', extensions: { code: 'INVALID_CREDENTIALS' } }] });
    }
    if (path === '/auth/me') {
      return this.loggedIn
        ? jsonReply(200, { user: { id: this.userId, email: EMAIL, displayName: this.userName } })
        : jsonReply(401, { errors: [{ message: 'Not logged in', extensions: { code: 'UNAUTHENTICATED' } }] });
    }
    if (path === '/auth/logout') {
      this.loggedIn = false;
      return jsonReply(204, undefined, { 'set-cookie': '__Host-session=; Max-Age=0; Path=/' });
    }
    if (path === '/graphql') {
      if (!this.loggedIn) {
        return jsonReply(401, gqlError('UNAUTHENTICATED', 'Not logged in'));
      }
      const gate = this.gates.find((g) => g.op === op);
      if (gate) {
        this.gates = this.gates.filter((g) => g !== gate);
        await gate.release;
      }
      return this.graphql(op, variables ?? {});
    }
    return jsonReply(404, { status: 'not found' });
  }

  private takeFailure(key: string) {
    const index = this.failures.findIndex((f) => f.op === key);
    if (index < 0) {
      return undefined;
    }
    const [failure] = this.failures.splice(index, 1);
    return failure;
  }

  private graphql(op: string | null, v: Record<string, unknown>): Response {
    if (op === 'Books') {
      const limit = v.limit as number;
      const offset = v.offset as number;
      const all = [...this.books.values()].sort((a, b) => a.title.localeCompare(b.title));
      const filtered = all.filter((row) => this.matches(row, (v.where ?? {}) as Record<string, unknown>));
      return jsonReply(200, { data: { books: filtered.slice(offset, offset + limit) } });
    }
    if (op === 'Book') {
      return jsonReply(200, { data: { book: this.books.get(v.id as string) ?? null } });
    }
    if (op === 'CreateBook') {
      const input = v.input as Partial<Row> & { title: string };
      const row = this.seed({ ...input, borrowerName: input.borrowerName ?? null, dueOn: input.dueOn ?? null, author: input.author ?? null });
      return jsonReply(200, { data: { createBook: row } });
    }
    if (op === 'UpdateBook') {
      const row = this.books.get(v.id as string);
      if (!row) {
        return jsonReply(200, gqlError('NOT_FOUND'));
      }
      if (row.version !== v.version) {
        return jsonReply(200, gqlError('VERSION_CONFLICT', 'version conflict', { currentVersion: row.version }));
      }
      const input = v.input as Record<string, unknown>;
      const next: Row = { ...row, version: row.version + 1 };
      for (const field of ['title', 'author', 'isbn', 'note', 'borrowerName', 'dueOn'] as const) {
        if (field in input && !(field === 'title' && input[field] === null)) {
          (next as unknown as Record<string, unknown>)[field] = input[field];
        }
      }
      this.books.set(row.id, next);
      return jsonReply(200, { data: { updateBook: next } });
    }
    if (op === 'DeleteBook') {
      const row = this.books.get(v.id as string);
      if (!row) {
        return jsonReply(200, gqlError('NOT_FOUND'));
      }
      if (row.version !== v.version) {
        return jsonReply(200, gqlError('VERSION_CONFLICT', 'version conflict', { currentVersion: row.version }));
      }
      this.books.delete(row.id);
      return jsonReply(200, { data: { deleteBook: true } });
    }
    return jsonReply(400, gqlError('BAD_USER_INPUT', 'unknown operation'));
  }

  /** A simple ilike: the pattern is `%text%` with \% \_ \\ escapes. Enough for the tests. */
  private matches(row: Row, where: Record<string, unknown>): boolean {
    for (const field of ['title', 'author'] as const) {
      const cond = where[field] as { ilike?: string } | undefined;
      if (cond?.ilike !== undefined) {
        const raw = cond.ilike.replace(/^%|%$/g, '');
        const needle = raw.replace(/\\([\\%_])/g, '$1').toLowerCase();
        const hay = (row[field] ?? '').toLowerCase();
        if (!hay.includes(needle)) {
          return false;
        }
      }
    }
    const lent = where.borrowerName as { isNull?: boolean } | undefined;
    if (lent?.isNull === true && row.borrowerName !== null) return false;
    if (lent?.isNull === false && row.borrowerName === null) return false;
    return true;
  }
}

/** Installs the fake API as fetch for the test. */
export const installFakeApi = (api: FakeApi): FakeApi => {
  vi.stubGlobal('fetch', api.fetch);
  return api;
};
