export type Route = { name: 'list' } | { name: 'new' } | { name: 'edit'; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hash routes: #/books, #/books/new, #/books/<id>. Anything else is the list. */
export const parseRoute = (hash: string): Route => {
  if (hash === '#/books/new') {
    return { name: 'new' };
  }
  const match = /^#\/books\/([^/]+)$/.exec(hash);
  if (match && UUID.test(match[1])) {
    return { name: 'edit', id: match[1] };
  }
  return { name: 'list' };
};

export const LIST_HASH = '#/books';
export const NEW_HASH = '#/books/new';
export const editHash = (id: string): string => `#/books/${id}`;

/** Same screen (and the same book) for two hashes. */
export const sameRoute = (a: Route, b: Route): boolean =>
  a.name === b.name && (a.name !== 'edit' || (b.name === 'edit' && a.id === b.id));
