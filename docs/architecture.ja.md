# アーキテクチャ

[English](architecture.md)

## 概要

```
 ブラウザ ── https://<サイト>/ ── 各クラウドの CDN・静的配信
    │                          （AWS S3 + CloudFront、Google Cloud Storage、Azure Blob の $web）
    │
    └── /api/* ──（インフラのリポジトリが設定する入口）── 同じクラウドのバックエンド API
```

- サイトは Vite でビルドした 1 ページの React アプリです。ビルドの出力は静的ファイルの集まり（`dist/`）です。画面（ログイン、本の一覧、作成と編集）は [screens.ja.md](screens.ja.md) に書いています。
- 3 つのクラウドのパイプラインが同じコミットをビルドし、`dist/` をそれぞれの静的配信へアップロードします。
- 画面が API を呼ぶのは、同じオリジンの `/api` だけです。`/api` を転送する入口は、インフラのリポジトリ（`cdktn_multicloud_webinfra`）の役割です。このリポジトリでは設定しません。
- 画面が使う API は、バックエンドリポジトリの [docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md) に書いています。この文書では繰り返しません。

## 画面とファイル

| ファイル | 役割 |
| --- | --- |
| `index.html` | ページの殻。差し込み先の `#root` と `<noscript>` の文 |
| `src/main.tsx` | React を `StrictMode` で起動し、CSS を読み込む |
| `src/App.tsx` | アプリの殻。セッション（`/api/auth/me`）、ハッシュによる画面の切り替え、見出し、通知、表示する画面を扱う。セッションが切れても画面は隠して残す |
| `src/app-context.ts` | 画面どうしで共有する値。利用者、読んだ本の記憶、一覧の保存、画面の移動、通知、セッションの終了 |
| `src/screens/LoginScreen.tsx` | ログインと、失敗したときのメッセージ |
| `src/screens/BookListScreen.tsx` | 検索、絞り込み、ページ送り、削除 |
| `src/screens/BookFormScreen.tsx` | 作成と編集、貸し出し、返却、延長、冪等キーを使う保存 |
| `src/components/Footer.tsx` | コミット、Node.js、クラウドと API のバージョン（読み込み中は「確認中」、読めない値は「不明」） |
| `src/components/ConfirmDialog.tsx`、`src/components/Link.tsx` | 確認のためのネイティブ `<dialog>`。保存していない変更があるときに先に確かめる、アプリ内のリンク |
| `src/api/client.ts` | `fetch` による呼び出し、エラーの形（`ApiError`）、GraphQL の呼び出し |
| `src/api/shapes.ts` | 使う前に、すべての答えの形を確かめる |
| `src/api/auth.ts`、`src/api/books.ts` | 認証の呼び出し、`/api/healthz`、本の操作（GraphQL の文） |
| `src/lib/` | 日付（実在する日付、今日、延滞）、検索（`ilike` のエスケープ、`where` の引数）、入力の確認、本の記憶（最新の版）、ルート、冪等キー、一覧の保存 |
| `src/build-info.ts` | `fetch`（`cache: 'no-store'`）で `version.json` を読み、形を確かめる |
| `src/site.css` | スタイル。明るい色と暗い色（`prefers-color-scheme`） |
| `plugins/version-json.ts` | Vite のプラグイン。ビルドでは `version.json` を書き、開発サーバーでは同じ内容を返す |
| `vite.config.ts` | 開発サーバー（ポート 5173、`/api` の転送）、ビルドの設定、Vitest の設定 |

## ビルドの出力

`npm run build` は型チェックのあと `vite build` を実行し、次を出力します。

| ファイル | 内容 |
| --- | --- |
| `dist/index.html` | 画面。`assets/` のファイルだけを、絶対パスで参照する |
| `dist/assets/index-<ハッシュ>.js` | アプリ本体（React と画面） |
| `dist/assets/index-<ハッシュ>.css` | スタイル |
| `dist/version.json` | `{"commit": "<完全な SHA>", "node": "v22.24.0"}`。インデント 2 つと末尾の改行 |

- コミットは環境変数 `COMMIT_SHA` から取ります。設定されていなければ `git rev-parse HEAD` の結果を使います。値は完全な小文字の 16 進の SHA（40 文字または 64 文字）でなければならず、そうでなければビルドは失敗します。
- コミットは JavaScript にも CSS にも入りません。画面は実行時に `version.json` から読みます。そのため、新しいコミットで変わるのは `version.json` と、コードが変わったときのハッシュ付きのファイルだけです。
- 出力にはビルド時刻もクラウド名もソースマップも入りません。同じコミットからは、バイト単位で同じ出力になります。

## 出力のセキュリティの規則

各クラウドの入口は、次の Content-Security-Policy を送ります（`cdktn_multicloud_webinfra` の `app/src/config/frontend/securityheaders.ts` で設定）。

```
default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'
```

ビルドはこれに合わせています。

- インラインの `<script>` と `<style>`、`style=` とイベント属性がない
- `data:` の URI がない（`build.assetsInlineLimit` は `0`）
- `eval` と、画面や CSS の外部 URL がない
- `dist/` にソースマップがない

コードでは `dangerouslySetInnerHTML` を使いません。外から来た文字列は、文字として表示します。`VITE_` の変数はバンドルに出るので、公開してよい値だけを入れます。

`__tests__/build.test.ts` のテストは、これらの規則をビルドの出力で確かめます。ヘッダー自体は、サイトを配信する場所（インフラのリポジトリ）で設定します。テストはヘッダーを確かめません。

## バックエンドとの関係

| 項目 | 決めたこと |
| --- | --- |
| 呼び出し | `/api/...` への `fetch`。GraphQL のクライアントライブラリは使わない（API は `POST /api/graphql` の GraphQL。バックエンドの `docs/books-app.md` を参照） |
| ログイン | API が設定するセッションの Cookie（`__Host-session`、`HttpOnly`、`Secure`）。画面は読まない |
| 画面の切り替え | URL のハッシュ（`#/books`、`#/books/new`、`#/books/<id>`）。ルーターのライブラリは使わない。知らないハッシュは一覧を表示する。静的配信は `index.html` へ戻さないものと仮定しているので、パスは `/` のまま（仮定。配信先で確かめます） |
| 保存 | `localStorage` と `sessionStorage` は使わない。本とセッションはメモリにだけ保つ |
| バージョン | フッターは、このビルドのバージョンと、`/api/healthz` からクラウドと API のバージョンを表示する |
| GraphQL のフィールドの順序 | 選択の中で `id` を先頭のフィールドにしてはいけません。`src/api/books.ts` の `BOOK_FIELDS` は `title` から始まります。Azure の WAF は、`{ id <word>` で始まる本文を 403 で止めます。そうなると、本を扱うすべての画面が失敗します |
| エラー | 画面が扱うエラーコードごとに、画面の動作を 1 つ決めている（[screens.ja.md](screens.ja.md) を参照）。そのほかのコードは一般的なメッセージを表示する |
