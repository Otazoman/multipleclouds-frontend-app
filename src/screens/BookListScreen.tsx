import { useEffect, useRef, useState } from 'react';
import { deleteBook, getBook, listBooks } from '../api/books';
import type { ApiError } from '../api/client';
import type { Book } from '../api/shapes';
import { isSessionEnded, useApp } from '../app-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Link } from '../components/Link';
import { IdempotencyKeys } from '../lib/keys';
import { isOverdue, localToday } from '../lib/dates';
import { DEFAULT_QUERY, matchesStock, type ListCache } from '../lib/listcache';
import { editHash } from '../lib/route';
import type { ListQuery, SearchField, StockFilter } from '../lib/search';
import { codeOf, runWrite } from '../lib/write';

/** Wait this long after the last keystroke before searching. */
const SEARCH_DELAY_MS = 300;

const STOCK_LABELS: Record<StockFilter, string> = {
  all: 'すべて',
  stock: '在庫',
  lent: '貸出中',
};

const FIELD_LABELS: Record<SearchField, string> = {
  title: '書名',
  author: '著者',
};

const queryKey = (query: ListQuery): string => JSON.stringify(query);

export const BookListScreen = () => {
  const { memory, list, loginCount, expire, notify, setDirty } = useApp();
  const cached: ListCache | null = list.current;
  const [query, setQuery] = useState<ListQuery>(cached?.query ?? DEFAULT_QUERY);
  const [typed, setTyped] = useState(query.text);
  const [rows, setRows] = useState<Book[]>(cached?.rows ?? []);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const requestSeq = useRef(0);
  // The query that the shown rows belong to. A cached list is shown without a new read.
  const loadedKey = useRef<string | null>(cached ? queryKey(cached.query) : null);
  const deleteKeys = useRef(new IdempotencyKeys());
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    setDirty(false);
  }, [setDirty]);

  // Typing: search after a short pause. Changing the field or the filter searches at once.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => (current.text === typed ? current : { ...current, text: typed }));
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const load = async (next: ListQuery, offset: number, append: boolean) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const page = await listBooks(next, offset);
      if (seq !== requestSeq.current) {
        return; // an answer for an older search: ignored
      }
      // Pages can overlap when books change between two reads: each book shows once.
      const shown = append ? (list.current?.rows ?? []) : [];
      const ids = new Set(shown.map((row) => row.id));
      const merged = [...shown, ...page.items.filter((row) => !ids.has(row.id))];
      const cache: ListCache = { query: next, rows: merged, hasMore: page.hasMore };
      list.current = cache;
      loadedKey.current = queryKey(next);
      setRows(merged);
      setHasMore(page.hasMore);
    } catch (caught) {
      if (seq !== requestSeq.current) {
        return;
      }
      if (isSessionEnded(caught)) {
        if (!append) {
          loadedKey.current = null; // read again after the login
        }
        expire();
        return;
      }
      setError('一覧を読み込めませんでした。時間をおいて、もう一度お試しください。');
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
      }
    }
  };

  // A new search (or filter) reads page 1. The same query as the cache does not read again.
  useEffect(() => {
    const key = queryKey(query);
    if (loadedKey.current === key) {
      return;
    }
    loadedKey.current = key;
    setRows([]);
    setHasMore(false);
    void load(query, 0, false);
    // load reads the latest state through refs and the query argument only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, loginCount]);

  const changeQuery = (next: Partial<ListQuery>) => {
    setQuery((current) => ({ ...current, ...next }));
  };

  const today = localToday();
  // Each row shows the newest version known in this session; deleted books are hidden.
  const visible = rows
    .map((row) => memory.newest(row))
    .filter((book): book is Book => book !== null)
    .filter((book) => matchesStock(book, query.stock));

  const askDelete = (book: Book, button: HTMLButtonElement | null) => {
    deleteButtonRef.current = button;
    setDeleteTarget(book);
  };

  const closeDelete = () => {
    setDeleteTarget(null);
    deleteButtonRef.current?.focus();
  };

  const confirmDelete = async () => {
    const target = deleteTarget;
    if (target === null || deleting) {
      return;
    }
    setDeleting(true);
    try {
      const result = await runWrite(
        deleteKeys.current,
        { op: 'delete', id: target.id, version: target.version },
        (key) => deleteBook(target.id, target.version, key),
      );
      if (!result.ok) {
        throw result.error;
      }
      setError(null);
      memory.forget(target.id);
      setDeleteTarget(null);
      deleteButtonRef.current = null;
      headingRef.current?.focus();
      notify(`「${target.title}」を削除しました。`);
    } catch (caught) {
      setDeleteTarget(null);
      if (isSessionEnded(caught)) {
        expire();
        return;
      }
      const code = codeOf(caught);
      if (code === 'NOT_FOUND') {
        memory.forget(target.id);
        setError('この本は削除されています。一覧を更新しました。');
      } else if (code === 'VERSION_CONFLICT') {
        // The read can lag behind the primary; then the row keeps the old version
        // and the next attempt reads it again.
        const latest = await getBook(target.id).catch(() => null);
        const newest = latest === null ? target : memory.remember(latest);
        const needed = (caught as ApiError).currentVersion ?? target.version + 1;
        setError(
          newest.version >= needed
            ? `「${target.title}」は他の人が更新しました。最新の内容に更新しました。内容を確認してから、もう一度削除してください。`
            : `「${target.title}」は他の人が更新しましたが、最新の内容をまだ読み込めません。少し待ってから、もう一度削除してください。`,
        );
      } else if (code === 'COMMIT_UNCONFIRMED') {
        setError(`「${target.title}」が削除されたかどうかを確認できません。「再読み込み」で確かめてください。`);
      } else {
        setError(`「${target.title}」を削除できませんでした。時間をおいて、もう一度お試しください。`);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-labelledby="list-title" className="stack">
      <div className="page-head">
        <h2 id="list-title" tabIndex={-1} ref={headingRef}>書籍の一覧</h2>
        <button type="button" className="secondary small" disabled={loading} onClick={() => void load(query, 0, false)}>
          再読み込み
        </button>
      </div>

      {error !== null && (
        <p className="error" role="alert">{error}</p>
      )}

      <form className="stack search-form" role="search" onSubmit={(event) => event.preventDefault()}>
        <div className="field">
          <label htmlFor="search-text">検索</label>
          <input
            id="search-text"
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="検索する文字"
            autoComplete="off"
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="search-field">検索する項目</label>
            <select
              id="search-field"
              value={query.field}
              onChange={(event) => changeQuery({ field: event.target.value as SearchField })}
            >
              {(Object.keys(FIELD_LABELS) as SearchField[]).map((field) => (
                <option key={field} value={field}>{FIELD_LABELS[field]}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="stock-filter">状態</label>
            <select
              id="stock-filter"
              value={query.stock}
              onChange={(event) => changeQuery({ stock: event.target.value as StockFilter })}
            >
              {(Object.keys(STOCK_LABELS) as StockFilter[]).map((stock) => (
                <option key={stock} value={stock}>{STOCK_LABELS[stock]}</option>
              ))}
            </select>
          </div>
        </div>
      </form>

      <p className="muted" role="status" aria-live="polite">
        {loading ? '読み込んでいます…' : `表示中 ${visible.length} 件`}
      </p>

      {visible.length > 0 && (
        <ul className="book-list" aria-label="本の一覧">
          {visible.map((book) => {
            const overdue = isOverdue(book, today);
            return (
              <li key={book.id} className="book-row">
                <div className="book-main">
                  <Link hash={editHash(book.id)} className="book-title">{book.title}</Link>
                  <p className="muted">{book.author ?? '著者なし'}</p>
                  <p>
                    <span className={book.borrowerName === null ? 'tag stock' : 'tag lent'}>
                      {book.borrowerName === null ? '在庫' : '貸出中'}
                    </span>
                    {book.borrowerName !== null && (
                      <span className="status-text">
                        {book.borrowerName}、返却日 {book.dueOn ?? '未設定'}
                      </span>
                    )}
                    {overdue && <span className="tag overdue">延滞</span>}
                  </p>
                </div>
                <button
                  type="button"
                  className="danger small"
                  aria-label={`「${book.title}」を削除`}
                  onClick={(event) => askDelete(book, event.currentTarget)}
                  disabled={deleting}
                >
                  削除
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && visible.length === 0 && error === null && (
        <p className="muted">該当する本はありません。</p>
      )}

      {hasMore && (
        <div className="button-row">
          <button
            type="button"
            className="secondary"
            disabled={loading}
            onClick={() => void load(query, visible.length, true)}
          >
            もっと見る
          </button>
        </div>
      )}

      {deleteTarget !== null && (
        <ConfirmDialog
          title="本を削除しますか"
          message={`「${deleteTarget.title}」を削除します。元に戻せません。`}
          confirmLabel="削除する"
          cancelLabel="やめる"
          busy={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={closeDelete}
        />
      )}
    </section>
  );
};
