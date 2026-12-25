import { invalidResponse, isRecord } from './client';
import { isRealDate } from '../lib/dates';

export type User = { id: string; email: string; displayName: string };

export type Book = {
  id: string;
  title: string;
  author: string | null;
  isbn: string | null;
  note: string | null;
  borrowerName: string | null;
  /** YYYY-MM-DD, or null while the book is in stock. */
  dueOn: string | null;
  ownerCloud: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type Health = { status: string; cloud: string; version: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const str = (value: unknown, what: string): string => {
  if (typeof value !== 'string') {
    throw invalidResponse(what);
  }
  return value;
};

const nullableStr = (value: unknown, what: string): string | null => {
  if (value === null || value === undefined) {
    return null;
  }
  return str(value, what);
};

const nullableDate = (value: unknown, what: string): string | null => {
  const text = nullableStr(value, what);
  if (text !== null && !isRealDate(text)) {
    throw invalidResponse(what);
  }
  return text;
};

/** Checks the shape of one book from the API. Anything else is an error. */
export const parseBook = (value: unknown): Book => {
  if (!isRecord(value)) {
    throw invalidResponse('book');
  }
  const id = str(value.id, 'book.id');
  if (!UUID.test(id)) {
    throw invalidResponse('book.id');
  }
  const version = value.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw invalidResponse('book.version');
  }
  return {
    id,
    title: str(value.title, 'book.title'),
    author: nullableStr(value.author, 'book.author'),
    isbn: nullableStr(value.isbn, 'book.isbn'),
    note: nullableStr(value.note, 'book.note'),
    borrowerName: nullableStr(value.borrowerName, 'book.borrowerName'),
    dueOn: nullableDate(value.dueOn, 'book.dueOn'),
    ownerCloud: str(value.ownerCloud, 'book.ownerCloud'),
    version,
    createdAt: str(value.createdAt, 'book.createdAt'),
    updatedAt: str(value.updatedAt, 'book.updatedAt'),
  };
};

export const parseBookOrNull = (value: unknown): Book | null => {
  if (value === null) {
    return null;
  }
  return parseBook(value);
};

export const parseBookList = (value: unknown): Book[] => {
  if (!Array.isArray(value)) {
    throw invalidResponse('books');
  }
  return value.map(parseBook);
};

export const parseUser = (value: unknown): User => {
  if (!isRecord(value)) {
    throw invalidResponse('user');
  }
  return {
    id: str(value.id, 'user.id'),
    email: str(value.email, 'user.email'),
    displayName: str(value.displayName, 'user.displayName'),
  };
};

/** Answers of /auth/login and /auth/me: `{user: {...}}`. */
export const parseUserAnswer = (body: unknown): User => {
  if (!isRecord(body)) {
    throw invalidResponse('user answer');
  }
  return parseUser(body.user);
};

export const parseHealth = (value: unknown): Health => {
  if (!isRecord(value)) {
    throw invalidResponse('healthz');
  }
  return {
    status: str(value.status, 'healthz.status'),
    cloud: str(value.cloud, 'healthz.cloud'),
    version: str(value.version, 'healthz.version'),
  };
};
