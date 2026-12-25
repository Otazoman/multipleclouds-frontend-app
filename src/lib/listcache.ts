import type { Book } from '../api/shapes';
import type { ListQuery, StockFilter } from './search';

/** The list as it was left, so that coming back does not read it again. Kept in App. */
export type ListCache = {
  query: ListQuery;
  /** Rows as the server returned them, in server order. The shown values come from memory. */
  rows: Book[];
  hasMore: boolean;
};

export const DEFAULT_QUERY: ListQuery = { field: 'title', text: '', stock: 'all' };

/** Same test as the stock filter, applied to a book that may have changed since it was read. */
export const matchesStock = (book: Book, stock: StockFilter): boolean => {
  if (stock === 'stock') {
    return book.borrowerName === null;
  }
  if (stock === 'lent') {
    return book.borrowerName !== null;
  }
  return true;
};

/**
 * A book created in this session shows in the cached list when the list is
 * unfiltered. When it belongs after the last loaded row and there are more
 * pages, it is left for "more": adding it would shift the next page by one.
 */
export const withCreated = (cache: ListCache | null, book: Book): ListCache | null => {
  if (cache === null || cache.query.text.trim() !== '' || cache.query.stock !== 'all') {
    return cache;
  }
  if (cache.rows.some((row) => row.id === book.id)) {
    return cache;
  }
  const rows = [...cache.rows, book].sort((a, b) => a.title.localeCompare(b.title));
  if (cache.hasMore && rows.at(-1) === book) {
    return cache;
  }
  return { ...cache, rows };
};
