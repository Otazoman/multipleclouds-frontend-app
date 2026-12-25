# アーキテクチャ

[English](architecture.md)

## 概要

```
 ブラウザ ── https://<サイト>/ ── 各クラウドの CDN・静的配信
    │                          （AWS S3 + CloudFront、Google Cloud Storage、Azure Blob の $web）
    │
    └── /api/* ──（インフラリポジトリが設定する入口）── 同じクラウドのバックエンド API
```

- サイトは Vite でビルドした 1 ページの React アプリです。ビルドの出力は静的ファイルの集まり（`dist/`）です。
- 3 つのクラウドのパイプラインが同じコミットをビルドし、`dist/` をそれぞれの静的配信へアップロードします。
- 画面が API を呼ぶのは、同じオリジンの `/api` だけです。`/api` を転送する入口は、インフラリポジトリ（`cdktn_multicloud_webinfra`）の役割です。このリポジトリでは設定しません。
- **書籍の画面はまだありません。** 今の画面はビルドの情報だけを表示します。予定の画面と使う API は、バックエンドリポジトリの [docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md) に書いています。

## 画面とファイル

| ファイル | 役割 |
| --- | --- |
| `index.html` | ページの殻。差し込み先の `#root` と `<noscript>` の文 |
| `src/main.tsx` | React を `StrictMode` で起動し、CSS を読み込む |
| `src/App.tsx` | 画面。コミット（短縮・完全）と Node.js のバージョンを表示する。`version.json` を読めないときは短い文を表示する |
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

- コミットは環境変数 `COMMIT_SHA` から取ります。設定されていなければ `git rev-parse HEAD` の結果を使います。値は完全な小文字の 16 進の SHA でなければならず、そうでなければビルドは失敗します。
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

`__tests__/build.test.ts` のテストは、これらの規則をビルドの出力で確かめます。ヘッダー自体は、サイトを配信する場所（インフラリポジトリ）で設定します。テストはヘッダーを確かめません。

## バックエンドとの関係

| 項目 | 決めたこと |
| --- | --- |
| 呼び出し | `/api/...` への `fetch`。GraphQL のクライアントライブラリは使わない（API は `POST /api/graphql` の GraphQL。バックエンドの `docs/books-app.md` を参照） |
| ログイン | API が設定するセッションの Cookie（`__Host-session`、`HttpOnly`、`Secure`）。画面は読まない |
| 画面の切り替え | 予定: URL のハッシュ（`#/books`）。ルーターのライブラリは使わない。静的配信は `index.html` へ戻さないものと仮定しているので、パスは `/` のまま（仮定。配信先で確かめます） |
| バージョン | 画面は、このビルドのバージョンを表示する。API のバージョンは、画面ができたときに API（`/api/healthz`）から表示する |

## 予定の画面（まだ作っていません）

予定の画面は、ログイン、本の一覧、本の作成と編集の画面です。今はこのリポジトリに含まれていません。追加するときは、この文書と `docs/getting-started.ja.md` も更新します。
