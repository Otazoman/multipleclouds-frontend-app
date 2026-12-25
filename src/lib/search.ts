/** Escapes the LIKE wildcards so that the user's text is matched as typed. */
export const escapeLike = (text: string): string => text.replace(/[\\%_]/g, (ch) => `\\${ch}`);

/** "Contains" pattern for ilike. The value is sent as a GraphQL variable, so no further escaping is needed. */
export const containsPattern = (text: string): string => `%${escapeLike(text)}%`;

export type SearchField = 'title' | 'author';
export type StockFilter = 'all' | 'stock' | 'lent';

export type ListQuery = {
  field: SearchField;
  text: string;
  stock: StockFilter;
};

/** Builds the `where` argument. AND only: one search field at a time. */
export const buildWhere = (query: ListQuery): Record<string, unknown> => {
  const where: Record<string, unknown> = {};
  const text = query.text.trim();
  if (text !== '') {
    where[query.field] = { ilike: containsPattern(text) };
  }
  if (query.stock === 'stock') {
    where.borrowerName = { isNull: true };
  } else if (query.stock === 'lent') {
    where.borrowerName = { isNull: false };
  }
  return where;
};
