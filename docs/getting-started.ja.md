# はじめに

[English](getting-started.md)

この文書は、ローカルでの作業を扱います。インストール、確認、開発サーバー、ローカルのバックエンドです。パイプラインとクラウドについては [operations.ja.md](operations.ja.md) を参照してください。

## 1. 準備

- Node.js 22.24.0（`.nvmrc` のバージョン）。nvm を使うなら、このフォルダで `nvm install` を実行します。
- npm（Node.js に含まれています）。
- git。`COMMIT_SHA` を指定せずにビルドするときに使います（ビルドは `git rev-parse HEAD` を読みます）。
- ローカルのバックエンド（3 節）を使うときは、Docker とバックエンドのリポジトリ（`multipleclouds-api-app`）。

## 2. インストールと確認

```sh
npm ci
npm run typecheck
npm test
COMMIT_SHA=$(git rev-parse HEAD) npm run build
```

- `npm ci` は `package-lock.json` の正確な版を入れます。`npm install` の代わりに使います。
- `npm test` は、サイトを一時フォルダにビルドして出力を確かめます（[architecture.ja.md](architecture.ja.md) を参照）。`dist/` は変えません。
- `npm run build` は `dist/`（`index.html`、`assets/`、`version.json`）を出力します。
- `COMMIT_SHA` を指定しないと、ビルドは `git rev-parse HEAD` を使います。このフォルダが git のリポジトリでなければ、完全なコミットの SHA を `COMMIT_SHA` に設定してください。

## 3. 開発サーバー

```sh
npm run dev
```

- http://localhost:5173 を開きます。ポートは固定です。使用中なら、サーバーは起動しません。
- 開発サーバーも `version.json` を返すので、画面には作業中のコードのコミット（`COMMIT_SHA` または `git rev-parse HEAD`）が表示されます。
- `/api` は、パスを変えずに `http://localhost:8081` へ転送します。これはバックエンドの `compose.yaml` にある AWS の API です。別の API へ転送するには、次のようにします。

  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```

  `API_PROXY_TARGET` は `vite.config.ts` でだけ読みます。
- 画面はまだ `/api` を呼びません。転送は、これから作る書籍の画面のために用意しています。

## 4. ログインのあるローカルのバックエンド

書籍の画面は API を通してログインします。ローカルでそれを動かすには、セッションの鍵と許可する Origin を設定してバックエンドを起動します。バックエンドのコード（`src/config.ts`、`src/server.ts`、`src/auth/session.ts`）と README で確かめた内容は次のとおりです。

- `SESSION_SECRET`（32 バイト以上）を設定するとログインが有効になります。未設定では、API はセッションを確かめません。バックエンドの `compose.yaml` は、これを `LOCAL_SESSION_SECRET` から受け取ります。
- `ALLOWED_ORIGIN` は、このサイトの Origin `http://localhost:5173` と完全に一致させます。API は、別の `Origin` を持つ `POST` をすべて `403` で断ります。Vite の転送は `Origin` ヘッダーを変えません（`changeOrigin` は使っていません）。そのため、ブラウザの Origin はそのまま API に届きます。compose ファイルは、これを `LOCAL_ALLOWED_ORIGIN` から受け取ります。
- セッションの Cookie は `__Host-session` で、`Secure` が付きます。ブラウザは `http://localhost` の `Secure` Cookie を受け付けます。そのため、`localhost` を使ってください（`127.0.0.1` や別のホスト名では届きません）。すべてのブラウザで受け付けるかは、まだ確かめていません。書籍の画面を作るときに確かめます。
- API は `/api` の接頭辞を自分で取り除きます。転送で接頭辞を消してはいけません。この転送は、パスを変えないので合っています。

手順（バックエンドのリポジトリで、README の「ローカルテスト（3 ノード）」の節に従います）:

```sh
# multicloud_api_apps で、ログインとこのサイトの Origin を指定してノードを起動する
LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d

# 利用者を作る（完全なコマンドはバックエンドの README にあります）
```

そのあと、このリポジトリで `npm run dev` を実行し、http://localhost:5173 を開きます。

API とログインは、バックエンドの `docs/books-app.md` に書かれています。この文書では繰り返しません。

## 5. 変更の確認

変更のたびに `npm run typecheck` と `npm test` を実行してください。変わった動作にはテストを追加します。テストを通すために、テストを書き換えてはいけません。
