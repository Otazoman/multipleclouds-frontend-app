// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { EMAIL, FakeApi, installFakeApi, PASSWORD } from './support/fake-api';

let api: FakeApi;

const OPTS = { timeout: 3000 };

beforeEach(() => {
  location.hash = '';
  api = installFakeApi(new FakeApi());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fillLogin = (email: string, password: string) => {
  fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'ログイン' }));
};

const loginAs = async () => {
  render(<App />);
  await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
  fillLogin(EMAIL, PASSWORD);
  return screen.findByRole('heading', { name: '書籍の一覧' }, OPTS);
};

const openBook = async (title: string) => {
  const link = await screen.findByRole('link', { name: title }, OPTS);
  fireEvent.click(link);
  // The form appears when the book has been read.
  await screen.findByLabelText('メモ', {}, OPTS);
  return screen.findByRole('heading', { name: '本の編集' }, OPTS);
};

const bookList = () => screen.getByRole('list', { name: '本の一覧' });

const updateCalls = () => api.callsFor('UpdateBook');

describe('login', () => {
  it('shows a general message for a wrong password, without saying which part was wrong', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, 'wrong-password-123');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('メールアドレスかパスワードが正しくありません。');
    expect(alert).toBe(document.activeElement);
    expect((screen.getByLabelText('パスワード') as HTMLInputElement).value).toBe('');
  });

  it('shows the waiting time when the login is locked', async () => {
    api.fail('/auth/login', 'LOCKED', { status: 429, retryAfter: '600' });
    render(<App />);
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, PASSWORD);
    expect((await screen.findByRole('alert')).textContent).toContain('約 10 分');
  });

  it('shows the general message for any other failure', async () => {
    api.fail('/auth/login', 'HTTP_ERROR', { status: 503 });
    render(<App />);
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, PASSWORD);
    expect((await screen.findByRole('alert')).textContent).toBe('ログインできませんでした。時間をおいて、もう一度お試しください。');
  });
});

describe('list', () => {
  it('shows 20 books, then more with "もっと見る"', async () => {
    for (let i = 0; i < 21; i += 1) {
      api.seed({ title: `Book ${String(i).padStart(2, '0')}` });
    }
    await loginAs();
    expect(await within(await screen.findByRole('list', { name: '本の一覧' }, OPTS)).findAllByRole('listitem')).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: 'もっと見る' }));
    await waitFor(() => expect(within(bookList()).getAllByRole('listitem')).toHaveLength(21), OPTS);
    expect(screen.queryByRole('button', { name: 'もっと見る' })).toBeNull();
    expect(api.callsFor('Books').at(-1)?.variables).toMatchObject({ limit: 21, offset: 20 });
  });

  it('searches the title with % and _ escaped, after a short pause', async () => {
    api.seed({ title: 'Discount 100% guide' });
    api.seed({ title: 'Other book' });
    await loginAs();
    fireEvent.change(screen.getByLabelText('検索'), { target: { value: '100%' } });
    await waitFor(() => expect(api.callsFor('Books').at(-1)?.variables).toMatchObject({ where: { title: { ilike: '%100\\%%' } } }), OPTS);
    expect(await screen.findByRole('link', { name: 'Discount 100% guide' }, OPTS)).toBeTruthy();
  });

  it('ignores an answer of an older search that arrives late', async () => {
    api.seed({ title: 'alpha' });
    api.seed({ title: 'beta' });
    await loginAs();
    await screen.findByRole('link', { name: 'alpha' }, OPTS);
    let release: () => void = () => undefined;
    api.gates.push({ op: 'Books', release: new Promise<void>((resolve) => { release = resolve; }) });
    fireEvent.change(screen.getByLabelText('検索'), { target: { value: 'alp' } });
    await waitFor(() => expect(api.callsFor('Books').at(-1)?.variables).toMatchObject({ where: { title: { ilike: '%alp%' } } }), OPTS);
    fireEvent.change(screen.getByLabelText('検索'), { target: { value: 'bet' } });
    expect(await screen.findByRole('link', { name: 'beta' }, OPTS)).toBeTruthy();
    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByRole('link', { name: 'alpha' })).toBeNull();
    expect(screen.getByRole('link', { name: 'beta' })).toBeTruthy();
  });

  it('marks a lent book overdue only when the return date is before the local today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 25, 12, 0, 0));
    api.seed({ title: 'Late', borrowerName: 'Example Borrower', dueOn: '2026-12-24' });
    api.seed({ title: 'Due today', borrowerName: 'Example Borrower', dueOn: '2026-12-25' });
    api.seed({ title: 'In stock' });
    await loginAs();
    const late = (await screen.findByRole('link', { name: 'Late' }, OPTS)).closest('li') as HTMLElement;
    expect(within(late).getByText('延滞')).toBeTruthy();
    const today = screen.getByRole('link', { name: 'Due today' }).closest('li') as HTMLElement;
    expect(within(today).queryByText('延滞')).toBeNull();
  });

  it('deletes after a confirmation dialog, with the version of the book', async () => {
    api.seed({ title: 'Remove me', version: 4 });
    await loginAs();
    fireEvent.click(await screen.findByRole('button', { name: '「Remove me」を削除' }, OPTS));
    const dialog = await screen.findByRole('dialog', { name: '本を削除しますか' });
    fireEvent.click(within(dialog).getByRole('button', { name: '削除する' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Remove me' })).toBeNull(), OPTS);
    expect(api.callsFor('DeleteBook')[0]?.variables).toMatchObject({ version: 4 });
  });

  it('does not skip a book on the next page after a deletion', async () => {
    for (let i = 0; i < 25; i += 1) {
      api.seed({ title: `Book ${String(i).padStart(2, '0')}` });
    }
    await loginAs();
    fireEvent.click(await screen.findByRole('button', { name: '「Book 03」を削除' }, OPTS));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '削除する' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Book 03' })).toBeNull(), OPTS);
    fireEvent.click(screen.getByRole('button', { name: 'もっと見る' }));
    await waitFor(() => expect(within(bookList()).getAllByRole('listitem')).toHaveLength(24), OPTS);
    expect(screen.getByRole('link', { name: 'Book 20' })).toBeTruthy();
  });

  it('resends an unconfirmed deletion once with the same key', async () => {
    api.seed({ title: 'Unsure delete' });
    api.fail('DeleteBook', 'COMMIT_UNCONFIRMED');
    await loginAs();
    fireEvent.click(await screen.findByRole('button', { name: '「Unsure delete」を削除' }, OPTS));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '削除する' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Unsure delete' })).toBeNull(), OPTS);
    const keys = api.callsFor('DeleteBook').map((c) => (c.variables as { key: string }).key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('can read the list again after a failure', async () => {
    api.seed({ title: 'Later' });
    api.fail('Books', 'INTERNAL');
    await loginAs();
    expect((await screen.findByRole('alert')).textContent).toContain('一覧を読み込めませんでした');
    fireEvent.click(screen.getByRole('button', { name: '再読み込み' }));
    expect(await screen.findByRole('link', { name: 'Later' }, OPTS)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the list when the user leaves for the form and comes back (no new read)', async () => {
    api.seed({ title: 'Stay' });
    await loginAs();
    await screen.findByRole('link', { name: 'Stay' }, OPTS);
    const before = api.callsFor('Books').length;
    fireEvent.click(screen.getByRole('link', { name: '新規作成' }));
    await screen.findByRole('heading', { name: '本の新規作成' }, OPTS);
    fireEvent.click(screen.getByRole('link', { name: '一覧へ戻る' }));
    expect(await screen.findByRole('link', { name: 'Stay' }, OPTS)).toBeTruthy();
    expect(api.callsFor('Books').length).toBe(before);
  });
});

describe('form', () => {
  it('creates a book with empty optional fields as null, then opens the saved book', async () => {
    await loginAs();
    fireEvent.click(screen.getByRole('link', { name: '新規作成' }));
    await screen.findByRole('heading', { name: '本の新規作成' }, OPTS);
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toBe('入力内容を確認してください。');
    expect(api.callsFor('CreateBook')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('書名（必須）'), { target: { value: ' New Title ' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByRole('heading', { name: '本の編集' }, OPTS);
    expect(api.callsFor('CreateBook')[0]?.variables).toMatchObject({
      input: { title: 'New Title', author: null, isbn: null, note: null, borrowerName: null, dueOn: null },
    });
    expect(screen.getByDisplayValue('New Title')).toBeTruthy();
  });

  it('refuses one of borrower and due date without sending a request', async () => {
    api.seed({ title: 'Plain' });
    await loginAs();
    await openBook('Plain');
    fireEvent.change(screen.getByLabelText('借り手'), { target: { value: 'Example Borrower' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('借り手と返却日は両方入力するか、両方空にしてください。')).toBeTruthy();
    expect(updateCalls()).toHaveLength(0);
  });

  it('lends with both fields, and returns with both sent as null', async () => {
    api.seed({ title: 'Lend me' });
    await loginAs();
    await openBook('Lend me');
    fireEvent.change(screen.getByLabelText('借り手'), { target: { value: 'Example Borrower' } });
    fireEvent.change(screen.getByLabelText('返却日'), { target: { value: '2027-01-15' } });
    fireEvent.click(screen.getByRole('button', { name: '貸し出す' }));
    expect(await screen.findByText('貸し出しました。', {}, OPTS)).toBeTruthy();
    expect(updateCalls()[0]?.variables).toMatchObject({ version: 1, input: { borrowerName: 'Example Borrower', dueOn: '2027-01-15' } });
    fireEvent.click(screen.getByRole('button', { name: '返却' }));
    await waitFor(() => expect(updateCalls()).toHaveLength(2), OPTS);
    expect(updateCalls()[1]?.variables).toMatchObject({ version: 2, input: { borrowerName: null, dueOn: null } });
  });

  it('extends a lent book by sending only the new due date', async () => {
    api.seed({ title: 'Extend me', borrowerName: 'Example Borrower', dueOn: '2027-01-15' });
    await loginAs();
    await openBook('Extend me');
    await screen.findByDisplayValue('Example Borrower', {}, OPTS);
    fireEvent.change(screen.getByLabelText('返却日'), { target: { value: '2027-02-01' } });
    fireEvent.click(screen.getByRole('button', { name: '延長' }));
    await waitFor(() => expect(updateCalls()).toHaveLength(1), OPTS);
    expect(updateCalls()[0]?.variables).toMatchObject({ version: 1, input: { dueOn: '2027-02-01' } });
  });

  it('uses the same key when the same write is sent again, and a new key after a change', async () => {
    api.seed({ title: 'Keys' });
    api.fail('UpdateBook', 'PRIMARY_UNAVAILABLE');
    await loginAs();
    await openBook('Keys');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'first' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toContain('同じ内容をもう一度送れます');
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByText('保存しました。', {}, OPTS);
    const [first, second] = updateCalls().map((c) => (c.variables as { key: string }).key);
    expect(first).toBeTruthy();
    expect(second).toBe(first);

    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'second' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(updateCalls()).toHaveLength(3), OPTS);
    expect((updateCalls()[2]?.variables as { key: string }).key).not.toBe(first);
  });

  it('resends once with the same key after COMMIT_UNCONFIRMED', async () => {
    api.seed({ title: 'Unsure' });
    api.fail('UpdateBook', 'COMMIT_UNCONFIRMED');
    await loginAs();
    await openBook('Unsure');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByText('保存しました。', {}, OPTS);
    expect(updateCalls()).toHaveLength(2);
    expect((updateCalls()[0]?.variables as { key: string }).key).toBe((updateCalls()[1]?.variables as { key: string }).key);
  });

  it('sends a new key once after IDEMPOTENCY_KEY_REUSED, then reports success', async () => {
    api.seed({ title: 'Reused' });
    api.fail('UpdateBook', 'IDEMPOTENCY_KEY_REUSED');
    await loginAs();
    await openBook('Reused');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByText('保存しました。', {}, OPTS);
    expect(updateCalls()).toHaveLength(2);
    expect((updateCalls()[0]?.variables as { key: string }).key).not.toBe((updateCalls()[1]?.variables as { key: string }).key);
  });

  it('shows the general message for other failures and keeps the typed text', async () => {
    api.seed({ title: 'Other failure' });
    api.fail('UpdateBook', 'CONSTRAINT_VIOLATION');
    await loginAs();
    await openBook('Other failure');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'kept' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toBe('保存できませんでした。時間をおいて、もう一度お試しください。');
    expect(screen.getByDisplayValue('kept')).toBeTruthy();
  });

  it('shows the conflict, reloads the book and keeps what was typed', async () => {
    const row = api.seed({ title: 'Shared', note: 'old note' });
    await loginAs();
    await openBook('Shared');
    // A second session saves the book first.
    api.books.set(row.id, { ...row, title: 'Shared (changed elsewhere)', version: 2 });
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'my note' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toContain('他の人が本を更新しました');
    expect(screen.getByDisplayValue('my note')).toBeTruthy();
    expect(api.callsFor('Book')).toHaveLength(2);
    expect(screen.getByText('版 2')).toBeTruthy();
  });

  it('takes the other person\'s change in untouched fields, and shows the saved value of a field changed by both', async () => {
    const row = api.seed({ title: 'Shared', author: 'Old author', note: 'old note' });
    await loginAs();
    await openBook('Shared');
    api.books.set(row.id, { ...row, author: 'New author', note: 'their note', version: 2 });
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'my note' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('他の人が保存した値: their note', {}, OPTS)).toBeTruthy();
    expect(screen.getByDisplayValue('New author')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByText('保存しました。', {}, OPTS);
    expect(api.books.get(row.id)).toMatchObject({ author: 'New author', note: 'my note', version: 3 });
    expect(screen.queryByText('他の人が保存した値: their note')).toBeNull();
  });

  it('says so when the latest version cannot be read yet after a conflict', async () => {
    api.seed({ title: 'Lagging' });
    api.fail('UpdateBook', 'VERSION_CONFLICT', { extensions: { currentVersion: 2 } });
    await loginAs();
    await openBook('Lagging');
    fireEvent.change(await screen.findByLabelText('メモ'), { target: { value: 'mine' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toContain('まだ読み込めません');
    expect(screen.getByDisplayValue('mine')).toBeTruthy();
  });

  it('keeps a book that was just created when the read does not have it yet', async () => {
    await loginAs();
    fireEvent.click(screen.getByRole('link', { name: '新規作成' }));
    fireEvent.change(await screen.findByLabelText('書名（必須）'), { target: { value: 'Fresh' } });
    let release: () => void = () => undefined;
    api.gates.push({ op: 'Book', release: new Promise<void>((resolve) => { release = resolve; }) });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByRole('heading', { name: '本の編集' }, OPTS);
    await waitFor(() => expect(api.callsFor('Book')).toHaveLength(1), OPTS);
    api.books.clear();
    release();
    await waitFor(() => expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(false), OPTS);
    expect(screen.getByRole('heading', { name: '本の編集' })).toBeTruthy();
    expect(screen.getByDisplayValue('Fresh')).toBeTruthy();
  });

  it('does not move the focus while the user corrects a refused form', async () => {
    api.seed({ title: 'Focus' });
    await loginAs();
    await openBook('Focus');
    const title = await screen.findByLabelText('書名（必須）');
    const borrower = screen.getByLabelText('借り手');
    fireEvent.change(title, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('返却日'), { target: { value: '2027-01-15' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(document.activeElement).toBe(title), OPTS);
    borrower.focus();
    fireEvent.change(borrower, { target: { value: 'E' } });
    expect(document.activeElement).toBe(borrower);
  });

  it('shows a notice and returns to the list when the book was deleted', async () => {
    const row = api.seed({ title: 'Gone' });
    await loginAs();
    await openBook('Gone');
    api.books.delete(row.id);
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('この本は削除されました。', {}, OPTS)).toBeTruthy();
    expect(await screen.findByRole('heading', { name: '書籍の一覧' }, OPTS)).toBeTruthy();
  });

  it('shows the server message for BAD_USER_INPUT near the form', async () => {
    api.seed({ title: 'Bad' });
    api.fail('UpdateBook', 'BAD_USER_INPUT');
    await loginAs();
    await openBook('Bad');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('alert')).textContent).toContain('入力内容を確認してください。');
  });

  it('warns before leaving with unsaved changes, and stays when the user chooses to stay', async () => {
    api.seed({ title: 'Dirty' });
    await loginAs();
    await openBook('Dirty');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'typed' } });
    fireEvent.click(screen.getByRole('link', { name: '一覧へ戻る' }));
    const dialog = await screen.findByRole('dialog', { name: '保存していない変更があります' });
    fireEvent.click(within(dialog).getByRole('button', { name: '編集を続ける' }));
    expect(screen.getByRole('heading', { name: '本の編集' })).toBeTruthy();
    expect(screen.getByDisplayValue('typed')).toBeTruthy();
  });

  it('asks the browser before closing the tab with unsaved changes', async () => {
    api.seed({ title: 'Tab' });
    await loginAs();
    await openBook('Tab');
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'typed' } });
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe('session', () => {
  it('shows the login when the session ends, keeps the typed text, and does not resend after login', async () => {
    api.seed({ title: 'Keep' });
    await loginAs();
    await openBook('Keep');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'my typed memo' } });
    api.loggedIn = false;
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('heading', { name: 'ログイン' }, OPTS)).toBeTruthy();
    expect(screen.getByText('セッションの期限が切れました。ログインし直してください。')).toBeTruthy();
    const writesBefore = updateCalls().length;
    fillLogin(EMAIL, PASSWORD);
    await screen.findByRole('heading', { name: '本の編集' }, OPTS);
    expect(screen.getByDisplayValue('my typed memo')).toBeTruthy();
    expect(updateCalls()).toHaveLength(writesBefore);
  });

  it('reads the book after the login when the session ended before it was read', async () => {
    api.seed({ title: 'Reopen' });
    await loginAs();
    const link = await screen.findByRole('link', { name: 'Reopen' }, OPTS);
    api.loggedIn = false;
    fireEvent.click(link);
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, PASSWORD);
    expect(await screen.findByDisplayValue('Reopen', {}, OPTS)).toBeTruthy();
  });

  it('reads the list after the login when the session ended during a search', async () => {
    api.seed({ title: 'Found' });
    await loginAs();
    await screen.findByRole('link', { name: 'Found' }, OPTS);
    api.loggedIn = false;
    fireEvent.change(screen.getByLabelText('検索'), { target: { value: 'fou' } });
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, PASSWORD);
    expect(await screen.findByRole('link', { name: 'Found' }, OPTS)).toBeTruthy();
  });

  it('stays logged in on the page when the logout fails', async () => {
    await loginAs();
    api.fail('/auth/logout', 'HTTP_ERROR', { status: 503 });
    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(await screen.findByText(/ログアウトできませんでした/, {}, OPTS)).toBeTruthy();
    expect(screen.getByRole('heading', { name: '書籍の一覧' })).toBeTruthy();
  });

  it('drops everything open when another user logs in', async () => {
    api.seed({ title: 'Mine' });
    await loginAs();
    await openBook('Mine');
    fireEvent.change(screen.getByLabelText('メモ'), { target: { value: 'private' } });
    api.loggedIn = false;
    api.userId = '00000000-0000-4000-8000-000000000009';
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByRole('heading', { name: 'ログイン' }, OPTS);
    fillLogin(EMAIL, PASSWORD);
    expect(await screen.findByRole('heading', { name: '書籍の一覧' }, OPTS)).toBeTruthy();
    expect(screen.queryByDisplayValue('private')).toBeNull();
  });

  it('logs out and shows the login again', async () => {
    await loginAs();
    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(await screen.findByRole('heading', { name: 'ログイン' }, OPTS)).toBeTruthy();
    expect(api.callsFor('/auth/logout')).toHaveLength(1);
  });
});
