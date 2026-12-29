import { graphql, invalidResponse } from './client';
import { parseBook, parseBookList, parseBookOrNull, type Book } from './shapes';
import { buildWhere, type ListQuery } from '../lib/search';

/** Page size shown. One more row is asked for, so a full extra row means "more". */
export const PAGE_SIZE = 20;

/**
 * Do not put `id` first: the Azure WAF (managed rules) blocks a body with `{ id <word>`
 * with 403, and every book screen then fails when the public name leads to Azure.
 */
const BOOK_FIELDS = `title id author isbn note borrowerName dueOn ownerCloud version createdAt updatedAt`;

const LIST_QUERY = `query Books($where: BookWhere, $limit: Int!, $offset: Int!) {
  books(where: $where, orderBy: [{field: title, direction: ASC}], limit: $limit, offset: $offset) { ${BOOK_FIELDS} }
}`;

const BOOK_QUERY = `query Book($id: ID!) { book(id: $id) { ${BOOK_FIELDS} } }`;

const CREATE_MUTATION = `mutation CreateBook($input: CreateBookInput!, $key: String) {
  createBook(input: $input, idempotencyKey: $key) { ${BOOK_FIELDS} }
}`;

const UPDATE_MUTATION = `mutation UpdateBook($id: ID!, $version: Int!, $input: UpdateBookInput!, $key: String) {
  updateBook(id: $id, version: $version, input: $input, idempotencyKey: $key) { ${BOOK_FIELDS} }
}`;

const DELETE_MUTATION = `mutation DeleteBook($id: ID!, $version: Int!, $key: String) {
  deleteBook(id: $id, version: $version, idempotencyKey: $key)
}`;

export type BookInput = {
  title?: string;
  author?: string | null;
  isbn?: string | null;
  note?: string | null;
  borrowerName?: string | null;
  dueOn?: string | null;
};

export type ListPage = { items: Book[]; hasMore: boolean };

/** One page. Asks for PAGE_SIZE + 1 rows: the extra row only tells whether there is more. */
export const listBooks = async (query: ListQuery, offset: number): Promise<ListPage> => {
  const items = await graphql(
    LIST_QUERY,
    { where: buildWhere(query), limit: PAGE_SIZE + 1, offset },
    (data) => {
      if (typeof data !== 'object' || data === null || !('books' in data)) {
        throw invalidResponse('books answer');
      }
      return parseBookList(data.books);
    },
  );
  return { items: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE };
};

export const getBook = (id: string): Promise<Book | null> =>
  graphql(BOOK_QUERY, { id }, (data) => {
    if (typeof data !== 'object' || data === null || !('book' in data)) {
      throw invalidResponse('book answer');
    }
    return parseBookOrNull(data.book);
  });

export const createBook = (input: BookInput, key: string): Promise<Book> =>
  graphql(CREATE_MUTATION, { input, key }, (data) => {
    if (typeof data !== 'object' || data === null || !('createBook' in data)) {
      throw invalidResponse('create answer');
    }
    return parseBook(data.createBook);
  });

export const updateBook = (id: string, version: number, input: BookInput, key: string): Promise<Book> =>
  graphql(UPDATE_MUTATION, { id, version, input, key }, (data) => {
    if (typeof data !== 'object' || data === null || !('updateBook' in data)) {
      throw invalidResponse('update answer');
    }
    return parseBook(data.updateBook);
  });

export const deleteBook = (id: string, version: number, key: string): Promise<void> =>
  graphql(DELETE_MUTATION, { id, version, key }, (data) => {
    if (typeof data !== 'object' || data === null || !('deleteBook' in data) || data.deleteBook !== true) {
      throw invalidResponse('delete answer');
    }
    return undefined;
  });
