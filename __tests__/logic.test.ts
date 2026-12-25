import { describe, expect, it } from 'vitest';
import { isOverdue, isRealDate, localToday } from '../src/lib/dates';
import { buildWhere, containsPattern, escapeLike } from '../src/lib/search';
import { BookMemory } from '../src/lib/memory';
import { IdempotencyKeys } from '../src/lib/keys';
import { parseRoute, sameRoute } from '../src/lib/route';
import { codePointLength, validateValues, emptyValues, optionalText } from '../src/lib/validate';
import { parseBook, parseHealth } from '../src/api/shapes';
import { bookRow } from './support/fake-api';

const ID = '00000000-0000-4000-8000-000000000001';

describe('dates', () => {
  it('accepts real dates and refuses impossible ones', () => {
    expect(isRealDate('2027-01-15')).toBe(true);
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2027-02-30')).toBe(false);
    expect(isRealDate('2027-13-01')).toBe(false);
    expect(isRealDate('2027-1-5')).toBe(false);
  });

  it('uses the local date, so the overdue mark flips at local midnight', () => {
    expect(localToday(new Date(2026, 11, 25, 0, 0, 0))).toBe('2026-12-25');
    expect(localToday(new Date(2026, 11, 25, 23, 59, 59))).toBe('2026-12-25');
  });

  it('marks a lent book overdue only when the return date is before today', () => {
    const lent = { borrowerName: 'Example Borrower', dueOn: '2026-12-24' };
    expect(isOverdue(lent, '2026-12-25')).toBe(true);
    expect(isOverdue({ ...lent, dueOn: '2026-12-25' }, '2026-12-25')).toBe(false);
    expect(isOverdue({ borrowerName: null, dueOn: '2026-12-01' }, '2026-12-25')).toBe(false);
    expect(isOverdue({ borrowerName: 'Example Borrower', dueOn: null }, '2026-12-25')).toBe(false);
  });
});

describe('search', () => {
  it('escapes %, _ and backslash so the text is matched as typed', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b\\c')).toBe('a\\_b\\\\c');
    expect(containsPattern('100%')).toBe('%100\\%%');
  });

  it('builds where with AND only, and the stock filter', () => {
    expect(buildWhere({ field: 'author', text: ' Rust ', stock: 'stock' })).toEqual({
      author: { ilike: '%Rust%' },
      borrowerName: { isNull: true },
    });
    expect(buildWhere({ field: 'title', text: '', stock: 'lent' })).toEqual({ borrowerName: { isNull: false } });
    expect(buildWhere({ field: 'title', text: '', stock: 'all' })).toEqual({});
  });
});

describe('BookMemory', () => {
  const book = (version: number, title = 'T') => parseBook(bookRow({ id: ID, title, version }));

  it('never replaces a known book by an answer with a lower version', () => {
    const memory = new BookMemory();
    memory.remember(book(3, 'newer'));
    expect(memory.remember(book(2, 'older')).title).toBe('newer');
    expect(memory.newest(book(2, 'older'))?.version).toBe(3);
    expect(memory.remember(book(4, 'newest')).version).toBe(4);
  });

  it('hides a deleted book even when a lagging read still returns it', () => {
    const memory = new BookMemory();
    memory.remember(book(1));
    memory.forget(ID);
    expect(memory.newest(book(1))).toBeNull();
  });
});

describe('IdempotencyKeys', () => {
  it('keeps the key for the same request and makes a new one when the request changes', () => {
    const keys = new IdempotencyKeys();
    const first = keys.keyFor({ op: 'update', input: { note: 'a' } });
    expect(keys.keyFor({ op: 'update', input: { note: 'a' } })).toBe(first);
    expect(keys.keyFor({ op: 'update', input: { note: 'b' } })).not.toBe(first);
  });

  it('forgets the key after success, and renew gives a new one', () => {
    const keys = new IdempotencyKeys();
    const first = keys.keyFor({ op: 'x' });
    expect(keys.renew({ op: 'x' })).not.toBe(first);
    keys.clear();
    expect(keys.keyFor({ op: 'x' })).not.toBe(first);
  });
});

describe('routes', () => {
  it('reads the hash routes; unknown hashes go to the list', () => {
    expect(parseRoute('#/books')).toEqual({ name: 'list' });
    expect(parseRoute('#/books/new')).toEqual({ name: 'new' });
    expect(parseRoute(`#/books/${ID}`)).toEqual({ name: 'edit', id: ID });
    expect(parseRoute('#/books/not-an-id')).toEqual({ name: 'list' });
    expect(parseRoute('#/elsewhere')).toEqual({ name: 'list' });
    expect(parseRoute('')).toEqual({ name: 'list' });
    expect(sameRoute({ name: 'edit', id: ID }, { name: 'edit', id: ID })).toBe(true);
  });
});

describe('validation', () => {
  it('refuses one of borrower and due date without the other', () => {
    const borrowerOnly = { ...emptyValues(), title: 'T', borrowerName: 'Example Borrower' };
    expect(validateValues(borrowerOnly).dueOn).toBeTruthy();
    expect(validateValues(borrowerOnly).borrowerName).toBeUndefined();
    const dueOnly = { ...emptyValues(), title: 'T', dueOn: '2027-01-15' };
    expect(validateValues(dueOnly).borrowerName).toBeTruthy();
    expect(validateValues({ ...emptyValues(), title: 'T' })).toEqual({});
  });

  it('refuses a blank title, an impossible date and lengths over the limit (code points)', () => {
    expect(validateValues(emptyValues()).title).toBeTruthy();
    expect(validateValues({ ...emptyValues(), title: 'T', borrowerName: 'B', dueOn: '2027-02-30' }).dueOn).toBeTruthy();
    expect(validateValues({ ...emptyValues(), title: 'あ'.repeat(200) }).title).toBeUndefined();
    expect(validateValues({ ...emptyValues(), title: 'あ'.repeat(201) }).title).toBeTruthy();
    expect(codePointLength('𠮷'.repeat(3))).toBe(3);
  });

  it('sends empty optional text as null', () => {
    expect(optionalText('  ')).toBeNull();
    expect(optionalText(' x ')).toBe('x');
  });
});

describe('API answers', () => {
  it('rejects a book whose shape is wrong', () => {
    expect(() => parseBook({ ...bookRow({ id: ID, title: 'T' }), version: 0 })).toThrow();
    expect(() => parseBook({ ...bookRow({ id: ID, title: 'T' }), dueOn: '2027-02-30' })).toThrow();
    expect(() => parseBook({ ...bookRow({ id: 'x', title: 'T' }) })).toThrow();
    expect(() => parseBook(null)).toThrow();
  });

  it('checks the healthz answer', () => {
    expect(parseHealth({ status: 'ok', cloud: 'aws', version: '1' })).toEqual({ status: 'ok', cloud: 'aws', version: '1' });
    expect(() => parseHealth({ status: 'ok' })).toThrow();
  });
});
