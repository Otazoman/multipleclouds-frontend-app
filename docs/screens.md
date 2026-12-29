# Screens

[日本語](screens.ja.md)

The site has four screens for the books sample: login, the book list, the
form to create and edit a book, and a footer. They use the books API of the
backend. The API is documented in the backend repository, in
[docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md).
This page does not repeat the API.

Every screen has one column and works on a phone. The text is in Japanese.
The screens work with the keyboard and with screen readers: each field has a
label, errors are linked to their field, and messages are announced. Colors
follow the light or dark setting of the browser.

## Start and login

- The page asks `GET /api/auth/me` when it opens. A valid session shows the
  book list. Without one, the login screen shows.
- Email and password are sent to `POST /api/auth/login`. The password is
  cleared after every answer, success or failure.
- After a failed login, the message says that the email or the password is
  wrong. It does not say which part was wrong.
- When the account is locked after too many failures, the message says how
  long to wait (rounded up to minutes).

| Answer | Message |
| --- | --- |
| Email or password empty | メールアドレスとパスワードを入力してください。 |
| Wrong email or password, or a disabled account | メールアドレスかパスワードが正しくありません。 |
| Locked (too many failures) | ログインの失敗が続いたため、一時的に止めています。約 N 分待ってから、もう一度お試しください。 |
| Other failures | ログインできませんでした。時間をおいて、もう一度お試しください。 |

The logout button is in the header. It ends the session and shows the login
screen. If the logout fails, the page stays as it is and says so.

## Session end

- When any call answers that the session has ended, the login screen appears
  with the message セッションの期限が切れました。ログインし直してください。
- The screen that was open stays in memory, hidden. The text that was typed
  is still there after logging in again.
- Nothing is sent again automatically. The user presses the button again.
  A read that was stopped runs again after the login.
- If another user logs in, everything that was open is dropped, and the
  book list opens.

## Book list

- **Search:** type a text and choose the field: 書名 (title) or 著者 (author).
  The search starts a moment after the last keystroke. The text is matched
  as typed: `%`, `_` and `\` have no special meaning.
- **Status filter:** すべて (all), 在庫 (in stock) or 貸出中 (lent out).
- **Rows:** title, author, and the status. A lent book shows the borrower and
  the return date. A book is marked 延滞 (overdue) when the return date is
  before today. "Today" is the date of the browser.
- **Paging:** 20 books per page. もっと見る (more) loads the next 20. The
  list asks for one more book than it shows, to know whether there is more.
- **Order:** by title, A to Z. The API adds the book id at the end, so books
  with the same title keep a fixed order.
- **Delete:** 削除 opens a confirmation dialog. The default button is やめる
  (cancel). Deleting needs the confirmation button.

Answers of older searches that arrive late are ignored. The list shows the
last search that was asked.

Coming back to the list does not read it again. The list shows the books as
they were, with the newest versions known in this session. 再読み込み (reload)
reads the list again, to see changes by other users or after a failure.

## Create and edit

- **Fields:** 書名 (required, 200 characters), 著者 (200), ISBN (20), メモ (1000),
  借り手 (100), 返却日 (a date). The length is counted in characters. Spaces at
  the start and the end are removed. An empty optional field is saved with no value.
- **Lending:** 借り手 and 返却日 go together. Filling only one of them is
  refused in the form, and nothing is sent. The message is shown next to the
  empty field.
- **保存 (save):** creates the book or saves the changes. The date must exist
  (2027-02-30 is refused).
- **貸し出す (lend):** sets the borrower and the return date. It needs both. Only
  for a book in stock.
- **返却 (return):** clears the borrower and the return date. Only for a lent book.
- **延長 (extend):** changes the return date only. Only for a lent book.
  Lend, return and extend change only the lending fields. Other typed text stays.
- After a new book is saved, the edit screen of that book opens.
- Buttons are disabled while a request runs, so one change is not sent twice.

### Unsaved changes

- Going to another screen with unsaved changes asks first: 保存していない変更があります.
  The user can stay on the form or leave.
- Closing or reloading the tab with unsaved changes asks the browser to confirm.

### Conflicts and errors

- **Another user changed the book:** the book is read again, and the message
  says that someone else updated it. Fields the user has not changed take the
  latest values. Fields the user has changed keep the typed text. A field that
  both changed also shows the value the other person saved. If the read lags
  and does not have the latest version yet, the message asks the user to wait.
- **The book was deleted:** the screen goes back to the list, with the message
  この本は削除されました。 A book that is not found when it is opened also goes
  back to the list.
- **Not saved because the primary is down:** the message says that nothing was
  saved, and that the same content can be sent again. Sending the same content
  again uses the same request key, so it is not saved twice.
- **Unknown result:** the request is sent once more with the same key. If the
  result is still unknown, the message asks the user to check the list before
  sending again.
- **Other errors:** a general message, and the typed text stays.

## Messages

Short messages appear above the screen and are read by screen readers. They
disappear after a few seconds.

| Situation | Message (Japanese) |
| --- | --- |
| Title missing | 書名を入力してください。 |
| Only one of 借り手 and 返却日 | 借り手と返却日は両方入力するか、両方空にしてください。 |
| Any field invalid when saving | 入力内容を確認してください。 |
| Lend without both 借り手 and 返却日 | 借り手と返却日を入力してから、貸し出してください。 |
| Extend without both 借り手 and 返却日 | 借り手と返却日を入力してから、延長してください。 |
| Saved | 保存しました。 |
| Lent, returned, extended | 貸し出しました。 / 返却しました。 / 延長しました。 |
| Created | 「（書名）」を登録しました。 |
| Deleted | 「（書名）」を削除しました。 |
| Book no longer exists | この本は削除されました。 |
| Opened book not found | この本は見つかりませんでした。削除された可能性があります。 |
| Changed by another user | 他の人が本を更新しました。最新の内容を読み込みました。入力した内容は残しています。内容を確認して、もう一度操作してください。 |
| Changed by another user, latest version not readable yet | 他の人が本を更新しましたが、最新の内容をまだ読み込めません。入力した内容は残しています。少し待ってから、もう一度操作してください。 |
| Book list cannot be read | 一覧を読み込めませんでした。時間をおいて、もう一度お試しください。 |
| No book matches the search | 該当する本はありません。 |
| Book cannot be read when opened | 本を読み込めませんでした。一覧に戻って、もう一度開いてください。 |
| Delete: book already deleted | この本は削除されています。一覧を更新しました。 |
| Delete: changed by another user | 「（書名）」は他の人が更新しました。最新の内容に更新しました。内容を確認してから、もう一度削除してください。 |
| Delete: changed by another user, latest version not readable yet | 「（書名）」は他の人が更新しましたが、最新の内容をまだ読み込めません。少し待ってから、もう一度削除してください。 |
| Delete: result unknown | 「（書名）」が削除されたかどうかを確認できません。「再読み込み」で確かめてください。 |
| Delete: other failures | 「（書名）」を削除できませんでした。時間をおいて、もう一度お試しください。 |
| Logout failed | ログアウトできませんでした。時間をおいて、もう一度お試しください。 |
| The primary cannot save | 一時的に保存できません。何も保存されていないので、同じ内容をもう一度送れます。 |
| Result unknown | 保存されたかどうかを確認できません。一覧で確かめてから、もう一度送ってください。 |
| Other failures | 保存できませんでした。時間をおいて、もう一度お試しください。 |

## Footer

The footer is on every screen. It shows:

- the commit of this build (short and full) and the Node.js version, from
  `version.json`;
- the cloud that answered and the version of the API, from `GET /api/healthz`.

When a value cannot be read, the footer shows 不明 (unknown). The footer does
not block the other screens.

## Data and the database

- The reads come from the database of the cloud that answers. That database
  can be a little behind the primary database, so a book that was just
  written might show an older version for a moment.
- The page never replaces a book it knows with an answer that has a lower
  version. A book that was just created and is not in the reads yet is not
  treated as deleted.
- The page keeps everything in memory only. It does not store the session,
  the books or the passwords in the browser storage.

## Browser requirements

- The page needs a current browser with the native `<dialog>` element and
  `crypto.randomUUID`. The second one needs a secure context: `https://`, or
  `http://localhost` during development.
- Local development uses `http://localhost:5173`. The login cookie is `Secure`,
  and browsers accept it on `localhost`.
