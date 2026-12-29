import { afterEach, expect, it, vi } from 'vitest';
import { createBook, deleteBook, getBook, listBooks, updateBook } from '../src/api/books';
import { jsonReply } from './support/fake-api';

afterEach(() => vi.unstubAllGlobals());

// The Azure WAF answers 403 to `{ id <word>` (see BOOK_FIELDS in src/api/books.ts).
it('never sends a selection that starts with id', async () => {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonReply(200, { data: null }));
  vi.stubGlobal('fetch', fetchMock);

  // The answers are refused as invalid; only what was sent matters here.
  await Promise.allSettled([
    listBooks({ text: '', field: 'title', stock: 'all' }, 0),
    getBook('1'),
    createBook({ title: 'x' }, 'key'),
    updateBook('1', 1, { title: 'x' }, 'key'),
    deleteBook('1', 1, 'key'),
  ]);

  const queries = fetchMock.mock.calls.map(([, init]) => (JSON.parse(String(init?.body)) as { query: string }).query);
  expect(queries).toHaveLength(5);
  for (const query of queries) {
    expect(query).not.toMatch(/\{\s*id\s/);
  }
});
