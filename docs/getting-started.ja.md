# はじめに

[English](getting-started.md)

この文書は、ローカルでの作業を扱います。インストール、確認、開発サーバー、ローカルのバックエンドです。パイプラインとクラウドについては [operations.ja.md](operations.ja.md) を参照してください。

## 1. 準備

- Node.js 22.24.0（`.nvmrc` のバージョン）。nvm を使うなら、このフォルダで `nvm install` を実行します。
- npm（Node.js に含まれています）。
- git。`COMMIT_SHA` を指定せずにビルドするときに使います（ビルドは `git rev-parse HEAD` を読みます）。
- ローカルのバックエンド（4 節）を使うときは、Docker とバックエンドのリポジトリ（`multipleclouds-api-app`）。Node.js 24（利用者を作るとき）。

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
- 開発サーバーも `version.json` を返すので、フッターには作業中のコードのコミット（`COMMIT_SHA` または `git rev-parse HEAD`）が表示されます。
- `/api` は、パスを変えずに `http://localhost:8081` へ転送します。これはバックエンドの `compose.yaml` にある AWS の API です。別の API へ転送するには、次のようにします。

  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```

  `API_PROXY_TARGET` は `vite.config.ts` でだけ読みます。

## 4. ローカルのバックエンドと最初のログイン

画面は API を通してログインします。ローカルでは、バックエンドを Docker で 3 つのノードとして動かします。以下の手順は、バックエンドの `compose.yaml` と README のコマンドで確かめています。

- `SESSION_SECRET`（32 バイト以上）を設定するとログインが有効になります。未設定では、API はセッションを確かめません。バックエンドの `compose.yaml` は、これを `LOCAL_SESSION_SECRET` から受け取ります。
- `ALLOWED_ORIGIN` は、このサイトの Origin `http://localhost:5173` と完全に一致させます。API は、別の `Origin` を持つ `POST` をすべて `403` で断ります。compose ファイルは、これを `LOCAL_ALLOWED_ORIGIN` から受け取ります。Vite の転送は `Origin` ヘッダーを変えません。
- セッションの Cookie は `__Host-session` で、`Secure` が付きます。`127.0.0.1` ではなく `localhost` を使ってください。ブラウザは `http://localhost` で `Secure` の Cookie を受け付けます。（Chromium で確かめました。Cookie は `http://localhost` で届きます。）

### 4.1 バックエンドを起動する

バックエンドのリポジトリ（`multipleclouds-api-app`）で、Docker を使って実行します。

```sh
LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d --build
```

データベースを用意します。順序は、バックエンドの README（「ローカルテスト（3 ノード）」）に従います。

```sh
docker compose run --rm tools scripts/database-create.sh
docker compose run --rm tools scripts/migrate.sh
docker compose run --rm tools scripts/api-role-setup.sh
docker compose run --rm tools scripts/replication-setup.sh
docker compose run --rm tools scripts/switchover.sh aws
docker compose run --rm tools scripts/replication-status.sh
```

AWS の API が応答するか確かめます。`curl localhost:8081/readyz` が `"status":"ok"` を返します。

### 4.2 利用者を作る

利用者を作るには、バックエンドのパッケージが一度必要です（バックエンドのリポジトリで `npm ci` を実行します。Node.js は 24 が必要です）。パスワードは標準入力から読み、画面には表示しません。12 文字以上の使い捨てのパスワードを使ってください。

```sh
npm ci
printf '%s\n' 'local-example-password' | npm run -s hash-password | docker compose run --rm -T tools scripts/user-set.sh add user@example.com "Example User"
```

### 4.3 サイトを起動してログインする

このリポジトリで、次を実行します。

```sh
npm ci
npm run dev
```

http://localhost:5173 を開きます。`user@example.com` と、決めたパスワードでログインします。本の一覧が開きます。画面は [screens.ja.md](screens.ja.md) に書いています。

API とログインは、バックエンドの `docs/books-app.md` に書かれています。この文書では繰り返しません。

バックエンドを止めるには、そのリポジトリで `docker compose down` を実行します。データベースも消すなら `-v` を付けます。

## 5. 変更の確認

変更のたびに `npm run typecheck` と `npm test` を実行してください。変わった動作にはテストを追加します。テストを通すために、テストを書き換えてはいけません。
