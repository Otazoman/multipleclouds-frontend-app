import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createBook, getBook, updateBook, type BookInput } from '../api/books';
import type { ApiError } from '../api/client';
import type { Book } from '../api/shapes';
import { isSessionEnded, useApp } from '../app-context';
import { Link } from '../components/Link';
import { IdempotencyKeys } from '../lib/keys';
import { withCreated } from '../lib/listcache';
import { mergeLatest, type Merged } from '../lib/merge';
import { editHash, LIST_HASH } from '../lib/route';
import {
  emptyValues,
  hasErrors,
  optionalText,
  validateValues,
  type BookFormValues,
  type FieldErrors,
  type FieldName,
} from '../lib/validate';
import { codeOf, runWrite } from '../lib/write';

type Props = {
  /** The book to edit, or null for a new book. */
  id: string | null;
};

type LoadState = 'loading' | 'ready' | 'missing' | 'failed';
type Message = { kind: 'ok' | 'error'; text: string } | null;

const fromBook = (book: Book): BookFormValues => ({
  title: book.title,
  author: book.author ?? '',
  isbn: book.isbn ?? '',
  note: book.note ?? '',
  borrowerName: book.borrowerName ?? '',
  dueOn: book.dueOn ?? '',
});

/** Values as they are compared for "unsaved changes": trimmed, so spaces alone are not a change. */
const comparable = (values: BookFormValues): string =>
  JSON.stringify(
    (Object.keys(values) as FieldName[]).map((field) => values[field].trim()),
  );

const toInput = (values: BookFormValues): BookInput => ({
  title: values.title.trim(),
  author: optionalText(values.author),
  isbn: optionalText(values.isbn),
  note: optionalText(values.note),
  borrowerName: optionalText(values.borrowerName),
  dueOn: optionalText(values.dueOn),
});

type FieldProps = {
  id: FieldName;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  disabled: boolean;
  type?: 'text' | 'date';
  multiline?: boolean;
  autoComplete?: string;
  hint?: string;
};

const Field = ({ id, label, value, onChange, error, required = false, disabled, type = 'text', multiline = false, autoComplete, hint }: FieldProps) => {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    name: id,
    value,
    disabled,
    required,
    autoComplete: autoComplete ?? 'off',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  let control: ReactNode;
  if (multiline) {
    control = <textarea {...common} rows={4} />;
  } else {
    control = <input {...common} type={type} />;
  }
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? '（必須）' : ''}
      </label>
      {hint && <p id={hintId} className="muted hint">{hint}</p>}
      {control}
      {error && <p id={errorId} className="field-error">{error}</p>}
    </div>
  );
};

export const BookFormScreen = ({ id }: Props) => {
  const { memory, list, loginCount, expire, navigate, setDirty, notify } = useApp();

  // The first render uses the newest version known in this session, so a book
  // opened right after a write shows the saved values even if the read lags.
  const [initial] = useState(() => {
    const known = id === null ? undefined : memory.get(id);
    if (known === null) {
      return { book: null, values: emptyValues(), state: 'missing' as LoadState };
    }
    if (known === undefined) {
      return { book: null, values: emptyValues(), state: id === null ? 'ready' as LoadState : 'loading' as LoadState };
    }
    return { book: known, values: fromBook(known), state: 'loading' as LoadState };
  });

  const [book, setBook] = useState<Book | null>(initial.book);
  const [values, setValues] = useState<BookFormValues>(initial.values);
  const [baseline, setBaseline] = useState<BookFormValues>(initial.values);
  const [loadState, setLoadState] = useState<LoadState>(initial.state);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [conflicts, setConflicts] = useState<Merged['conflicts']>({});
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const keys = useRef(new IdempotencyKeys());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  // Set when a button was refused, so that typing never moves the focus.
  const focusError = useRef(false);

  const dirty = comparable(values) !== comparable(baseline);
  // Read by the one-time read below, which must see the current state.
  const stateRef = useRef({ book, values, baseline });
  stateRef.current = { book, values, baseline };

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    setDirty(dirty);
  }, [dirty, setDirty]);

  useEffect(() => () => setDirty(false), [setDirty]);

  useEffect(() => {
    if (message?.kind === 'error') {
      messageRef.current?.focus();
    }
  }, [message]);

  useEffect(() => {
    const first = (Object.keys(errors) as FieldName[]).find((field) => errors[field] !== undefined);
    if (focusError.current && first !== undefined) {
      focusError.current = false;
      document.getElementById(first)?.focus();
    }
  }, [errors]);

  // A book that no longer exists goes back to the list with a notice.
  useEffect(() => {
    if (loadState === 'missing') {
      setDirty(false);
      notify('この本は見つかりませんでした。削除された可能性があります。');
      navigate(LIST_HASH);
    }
  }, [loadState, navigate, notify, setDirty]);

  // Reads the book. Never replaces a newer version that is already known.
  // Runs again after a login when the session ended before the book was read.
  useEffect(() => {
    if (id === null || loadState !== 'loading') {
      return;
    }
    let cancelled = false;
    getBook(id)
      .then((latest) => {
        if (cancelled) {
          return;
        }
        // A read can lag behind the primary: a book that was just created may
        // not be there yet, so a known book is not treated as deleted.
        const newest = latest === null ? memory.get(id) : memory.newest(latest);
        if (newest === null || newest === undefined) {
          setLoadState('missing');
          return;
        }
        memory.remember(newest);
        const known = stateRef.current.book;
        if (known === null || newest.version > known.version) {
          applyLatest(newest);
        }
        setLoadState('ready');
      })
      .catch((caught: unknown) => {
        if (cancelled) {
          return;
        }
        if (isSessionEnded(caught)) {
          expire();
          return;
        }
        setLoadState('failed');
      });
    return () => {
      cancelled = true;
    };
    // Runs once per opened book and login. The state it needs is read through stateRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loginCount]);

  const update = (field: FieldName, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] === undefined ? current : { ...current, [field]: undefined }));
  };

  /** Shows a newer version. Only the fields the user has changed keep the typed text. */
  const applyLatest = (newest: Book) => {
    const { values: typed, baseline: saved } = stateRef.current;
    const latest = fromBook(newest);
    const merged = mergeLatest(saved, typed, latest);
    setBook(newest);
    setBaseline(latest);
    setValues(merged.values);
    setConflicts(merged.conflicts);
  };

  /**
   * Reads the book again after a version conflict. False when the read does not
   * have the current version yet (it can lag behind the primary) or fails.
   */
  const reloadAfterConflict = async (current: Book, currentVersion: number | undefined): Promise<boolean> => {
    try {
      const latest = await getBook(current.id);
      if (latest === null) {
        return false;
      }
      const newest = memory.remember(latest);
      if (newest.version <= current.version) {
        return false;
      }
      applyLatest(newest);
      return currentVersion === undefined || newest.version >= currentVersion;
    } catch {
      return false;
    }
  };

  const failWrite = async (error: unknown, current: Book | null) => {
    if (isSessionEnded(error)) {
      expire();
      return;
    }
    switch (codeOf(error)) {
      case 'VERSION_CONFLICT': {
        const reloaded =
          current !== null && (await reloadAfterConflict(current, (error as ApiError).currentVersion));
        setMessage({
          kind: 'error',
          text: reloaded
            ? '他の人が本を更新しました。最新の内容を読み込みました。入力した内容は残しています。内容を確認して、もう一度操作してください。'
            : '他の人が本を更新しましたが、最新の内容をまだ読み込めません。入力した内容は残しています。少し待ってから、もう一度操作してください。',
        });
        return;
      }
      case 'NOT_FOUND':
        if (current !== null) {
          memory.forget(current.id);
        }
        setDirty(false);
        notify('この本は削除されました。');
        navigate(LIST_HASH);
        return;
      case 'BAD_USER_INPUT':
        setMessage({ kind: 'error', text: `入力内容を確認してください。${(error as ApiError).message}` });
        return;
      case 'PRIMARY_UNAVAILABLE':
        setMessage({
          kind: 'error',
          text: '一時的に保存できません。何も保存されていないので、同じ内容をもう一度送れます。',
        });
        return;
      case 'COMMIT_UNCONFIRMED':
        setMessage({
          kind: 'error',
          text: '保存されたかどうかを確認できません。一覧で確かめてから、もう一度送ってください。',
        });
        return;
      default:
        setMessage({ kind: 'error', text: '保存できませんでした。時間をおいて、もう一度お試しください。' });
    }
  };

  /** Runs one write on the current book. The button is disabled meanwhile, and busyRef guards a double submit. */
  const withBusy = async (action: () => Promise<void>) => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const save = async () => {
    // Checked before the fields are disabled: a disabled field cannot take the focus.
    const found = validateValues(values);
    setErrors(found);
    if (hasErrors(found)) {
      focusError.current = true;
      setMessage({ kind: 'error', text: '入力内容を確認してください。' });
      return;
    }
    await withBusy(async () => {
      setMessage(null);
      const input = toInput(values);
      if (id === null) {
        const result = await runWrite(keys.current, { op: 'create', input }, (key) => createBook(input, key));
        if (!result.ok) {
          await failWrite(result.error, null);
          return;
        }
        const created = memory.remember(result.value);
        list.current = withCreated(list.current, created);
        setDirty(false);
        notify(`「${created.title}」を登録しました。`);
        navigate(editHash(created.id));
        return;
      }
      if (book === null) {
        return;
      }
      const current = book;
      const result = await runWrite(
        keys.current,
        { op: 'update', id: current.id, version: current.version, input },
        (key) => updateBook(current.id, current.version, input, key),
      );
      if (!result.ok) {
        await failWrite(result.error, current);
        return;
      }
      const saved = memory.remember(result.value);
      setBook(saved);
      setBaseline(fromBook(saved));
      setConflicts({});
      setMessage({ kind: 'ok', text: '保存しました。' });
    });
  };

  /** Lending, return and extension: a change of the lending fields only. Other fields keep their typed values. */
  const changeLending = (input: BookInput, okText: string) =>
    withBusy(async () => {
      if (book === null) {
        return;
      }
      const current = book;
      const result = await runWrite(
        keys.current,
        { op: 'update', id: current.id, version: current.version, input },
        (key) => updateBook(current.id, current.version, input, key),
      );
      if (!result.ok) {
        await failWrite(result.error, current);
        return;
      }
      const changed = memory.remember(result.value);
      setBook(changed);
      setBaseline((previous) => ({
        ...previous,
        borrowerName: changed.borrowerName ?? '',
        dueOn: changed.dueOn ?? '',
      }));
      // Only what was sent: a borrower typed before an extension stays.
      setValues((previous) => ({
        ...previous,
        borrowerName: 'borrowerName' in input ? (changed.borrowerName ?? '') : previous.borrowerName,
        dueOn: changed.dueOn ?? '',
      }));
      setErrors({});
      setConflicts(({ borrowerName: _borrower, dueOn: _due, ...others }) => others);
      setMessage({ kind: 'ok', text: okText });
    });

  /** The lending pair (borrower and due date) must be complete before a request is sent. */
  const lendingErrors = (): FieldErrors => {
    const found = validateValues({ ...values, title: values.title.trim() === '' ? 'x' : values.title });
    return { borrowerName: found.borrowerName, dueOn: found.dueOn };
  };

  const lend = () => {
    const found = lendingErrors();
    setErrors((previous) => ({ ...previous, ...found }));
    if (hasErrors(found)) {
      focusError.current = true;
      setMessage({ kind: 'error', text: '借り手と返却日を入力してから、貸し出してください。' });
      return;
    }
    void changeLending(
      { borrowerName: optionalText(values.borrowerName), dueOn: optionalText(values.dueOn) },
      '貸し出しました。',
    );
  };

  const returnBook = () => {
    void changeLending({ borrowerName: null, dueOn: null }, '返却しました。');
  };

  const extend = () => {
    const found = lendingErrors();
    setErrors((previous) => ({ ...previous, ...found }));
    if (hasErrors(found)) {
      focusError.current = true;
      setMessage({ kind: 'error', text: '借り手と返却日を入力してから、延長してください。' });
      return;
    }
    void changeLending({ dueOn: optionalText(values.dueOn) }, '延長しました。');
  };

  /** For a field changed by both people: the saved value, next to the typed one. */
  const latestHint = (field: FieldName): string | undefined => {
    const latest = conflicts[field];
    return latest === undefined ? undefined : `他の人が保存した値: ${latest === '' ? '（空）' : latest}`;
  };

  const lent = book !== null && book.borrowerName !== null;
  const heading = id === null ? '本の新規作成' : '本の編集';

  return (
    <section aria-labelledby="form-title" className="stack">
      <div className="page-head">
        <h2 id="form-title" tabIndex={-1} ref={headingRef}>{heading}</h2>
        <Link hash={LIST_HASH}>一覧へ戻る</Link>
      </div>

      {loadState === 'loading' && <p role="status">読み込んでいます…</p>}
      {loadState === 'failed' && (
        <p className="error" role="alert">本を読み込めませんでした。一覧に戻って、もう一度開いてください。</p>
      )}
      {message !== null && (
        <p
          ref={messageRef}
          tabIndex={-1}
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={message.kind === 'error' ? 'error' : 'notice'}
        >
          {message.text}
        </p>
      )}
      {book !== null && <p className="muted">版 {book.version}</p>}

      {(id === null || book !== null) && loadState !== 'missing' && (
        <>
          <form
            className="stack"
            noValidate
            aria-busy={busy}
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void save();
            }}
          >
            <Field id="title" label="書名" value={values.title} onChange={(v) => update('title', v)} error={errors.title} hint={latestHint('title')} required disabled={busy} />
            <Field id="author" label="著者" value={values.author} onChange={(v) => update('author', v)} error={errors.author} hint={latestHint('author')} disabled={busy} />
            <Field id="isbn" label="ISBN" value={values.isbn} onChange={(v) => update('isbn', v)} error={errors.isbn} hint={latestHint('isbn')} disabled={busy} />
            <Field id="note" label="メモ" value={values.note} onChange={(v) => update('note', v)} error={errors.note} hint={latestHint('note')} disabled={busy} multiline />
            <fieldset className="lending">
              <legend>貸出（借り手と返却日は両方入力するか、両方空にします）</legend>
              <Field id="borrowerName" label="借り手" value={values.borrowerName} onChange={(v) => update('borrowerName', v)} error={errors.borrowerName} hint={latestHint('borrowerName')} disabled={busy} />
              <Field id="dueOn" label="返却日" value={values.dueOn} onChange={(v) => update('dueOn', v)} error={errors.dueOn} hint={latestHint('dueOn')} disabled={busy} type="date" />
            </fieldset>
            <div className="button-row">
              <button type="submit" disabled={busy || loadState !== 'ready'}>
                {busy ? '処理中…' : '保存'}
              </button>
            </div>
          </form>

          {book !== null && (
            <section aria-labelledby="lend-title" className="stack lending-actions">
              <h3 id="lend-title">貸し出し</h3>
              <p className="muted">
                {lent
                  ? `現在 ${book.borrowerName} さんに貸し出し中です。返却日は ${book.dueOn ?? '未設定'} です。`
                  : '在庫です。借り手と返却日を入力してから「貸し出す」を押してください。'}
              </p>
              <div className="button-row">
                <button
                  type="button"
                  onClick={lend}
                  disabled={busy || lent || values.borrowerName.trim() === '' || values.dueOn.trim() === ''}
                >
                  貸し出す
                </button>
                <button type="button" className="secondary" onClick={() => void returnBook()} disabled={busy || !lent}>
                  返却
                </button>
                <button type="button" className="secondary" onClick={extend} disabled={busy || !lent || values.dueOn.trim() === ''}>
                  延長
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
};
