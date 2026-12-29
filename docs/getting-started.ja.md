# はじめに

[English](getting-started.md)

手元での作業です。インストール、確認、開発サーバー、ローカルのバックエンドを扱います。配信とパイプラインは [operations.ja.md](operations.ja.md) を参照してください。

## 準備

- Node.js 22.24.0（`.nvmrc` のバージョン）。nvm を使うなら、このフォルダで `nvm install` を実行します。
- npm（Node.js に含まれています）。
- git。`COMMIT_SHA` を指定しないビルドと開発サーバーで必要です。その場合は `git rev-parse HEAD` の結果を使います。
- ローカルのバックエンドだけに必要なもの: Docker、バックエンドのリポジトリ（`multipleclouds-api-app`）、Node.js 24（利用者を作るとき）。

## 手元で動かす

**使うとき**: ブラウザで画面を見ながら変更したいとき。

### 基本のコマンド

1. このフォルダで、正確な版の依存関係を入れます。場所: ホスト。
   ```sh
   npm ci
   ```
   成功: エラーなく終わります。
2. 開発サーバーを起動します。場所: ホスト。
   ```sh
   npm run dev
   ```
   成功: ターミナルに `http://localhost:5173/` が表示されます。
3. ブラウザで http://localhost:5173 を開きます。成功: ログイン画面（ログイン済みなら本の一覧）が表示されます。ログインにはバックエンドが必要です。[ローカルのバックエンドでログインする](#ローカルのバックエンドでログインする) を参照してください。

### エラーが出た場合

| 表示 | 原因 | 対処 |
| --- | --- | --- |
| サーバーが起動しない（ポート 5173 が使用中） | ほかのプロセスがポート 5173 を使っています。ポートは固定です | そのプロセスを止めてから、`npm run dev` をやり直します |
| フッターのコミットが「不明」で、`/version.json` が `build: ERROR: COMMIT_SHA is not set and ...` を返す | このフォルダが git のリポジトリではなく、`COMMIT_SHA` も未設定です | `COMMIT_SHA=<完全なコミットの SHA> npm run dev` を実行します |
| `/api` への要求が失敗する、または本の一覧が出ない | ローカルのバックエンドが起動していない、または別のポートで動いています | バックエンドを起動します（[ローカルのバックエンドでログインする](#ローカルのバックエンドでログインする)）。または `API_PROXY_TARGET` を設定します（補足を参照） |

### 補足

- `/api` は、パスを変えずに `http://localhost:8081` へ転送します。これはバックエンドの `compose.yaml` にある AWS の API です。別の API へ転送するには、次のようにします。
  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```
  `API_PROXY_TARGET` は `vite.config.ts` でだけ読みます。
- 開発サーバーも `version.json` を返すので、フッターには作業中のコードのコミットが表示されます。

## 変更を確かめる

**使うとき**: 変更のたびに、配信する前に行います。

### 基本のコマンド

1. 型チェックをします。場所: ホスト。
   ```sh
   npm run typecheck
   ```
   成功: エラーが出ません。
2. テストを実行します。場所: ホスト。
   ```sh
   npm test
   ```
   成功: すべてのテストが通ります。テストは一時フォルダにビルドするので、`dist/` は変わりません。
3. 作業中のコミットでビルドします。場所: ホスト。
   ```sh
   COMMIT_SHA=$(git rev-parse HEAD) npm run build
   ```
   成功: `dist/index.html`、`dist/assets/`、`dist/version.json` ができます。`cat dist/version.json` で、作業中のコミットが表示されます。

### エラーが出た場合

| 表示 | 原因 | 対処 |
| --- | --- | --- |
| `build: ERROR: COMMIT_SHA is not set and \`git rev-parse HEAD\` failed.` | `COMMIT_SHA` がなく、読めるコミットもありません | 完全なコミットの SHA を `COMMIT_SHA` に設定するか、コミットのある git のリポジトリの中で実行します |
| `build: ERROR: commit "..." is not a full lowercase hexadecimal SHA.` | `COMMIT_SHA` が完全な小文字の SHA ではありません | 手順 3 のように `$(git rev-parse HEAD)` を使います |
| 型のエラー、またはテストの失敗 | 変更がコードや動作を壊しています | コードを直します。変わった動作にはテストを追加します。テストを通すためにテストを書き換えてはいけません |

### 補足

- `npm ci` は `package-lock.json` の正確な版を入れます。`npm install` の代わりに使います。
- `npm run build` は、まず型チェックを行い、そのあと Vite でビルドします。

## ローカルのバックエンドでログインする

**使うとき**: 手元で本の一覧や作成・編集の画面を使いたいとき。

### 基本のコマンド

1. ログインを有効にして、3 ノードのバックエンドを起動します。場所: バックエンドのリポジトリ。
   ```sh
   LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d --build
   ```
   続けて、データベースを用意します。手順は、バックエンドの [local-development.ja.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/local-development.ja.md) を参照してください。成功: `curl localhost:8081/readyz` が `"status":"ok"` を返します。
2. 利用者を作ります。場所: バックエンドのリポジトリ。`read` がパスワードを求めたら、12 文字以上の使い捨てのパスワードを入力します（画面には表示されません）。成功: 利用者が追加され、コマンドがエラーなく終わります。
   ```sh
   npm ci
   read -rs LOCAL_PASSWORD
   printf '%s\n' "$LOCAL_PASSWORD" | npm run -s hash-password | docker compose run --rm -T tools scripts/user-set.sh add user@example.com "Example User"
   unset LOCAL_PASSWORD
   ```
3. サイトを起動し（[手元で動かす](#手元で動かす) を参照）、http://localhost:5173 を開いて、`user@example.com` と手順 2 のパスワードでログインします。成功: 本の一覧が開きます。

### エラーが出た場合

| 表示 | 原因 | 対処 |
| --- | --- | --- |
| ログインの `403`、またはログインできない | バックエンドが Origin `http://localhost:5173` を許可していません（`LOCAL_ALLOWED_ORIGIN`）。API は、別の Origin からの `POST` を `403` で断ります | 手順 1 のコマンドで、バックエンドを起動し直します |
| ログインしても Cookie が保存されない | サイトを `127.0.0.1` で開いています。Cookie は `Secure` で、ブラウザは `localhost` でだけ受け付けます | http://localhost:5173 で開きます |
| `メールアドレスかパスワードが正しくありません。` | メールアドレスかパスワードが違う、または利用者を作っていません | 手順 2 を確かめます。必要なら別のパスワードで利用者を作り直します |
| `ログインの失敗が続いたため、一時的に止めています。約 N 分待ってから、もう一度お試しください。` | ログインの失敗が続いています | 表示された分だけ待ちます |
| `curl localhost:8081/readyz` が `"status":"ok"` を返さない | 手順 1 のデータベースの準備が終わっていません | バックエンドの文書の手順を終えます |

### 補足

- `SESSION_SECRET`（32 バイト以上）を設定するとログインが有効になります。バックエンドは、この値を `LOCAL_SESSION_SECRET` として受け取ります（手順 1）。
- ログインと API は、バックエンドの `docs/books-app.md` に書かれています。この文書では繰り返しません。
- パスワードをコマンドに直接書かないでください。手順 2 は、キーボードから読みます。

## ローカルのバックエンドを止める

**使うとき**: 作業が終わったとき、またはコンテナを止めたいとき。

### 基本のコマンド

1. バックエンドのコンテナを止めます。場所: バックエンドのリポジトリ。成功: `docker compose ps` で動いているサービスがありません。
   ```sh
   docker compose down
   ```
2. ローカルのデータベースも消すなら、`-v` を付けます。場所: バックエンドのリポジトリ。成功: データベースが消えています。次に使うときは、[ローカルのバックエンドでログインする](#ローカルのバックエンドでログインする) の手順 1 からやり直します。
   ```sh
   docker compose down -v
   ```

### 補足

- `-v` は、ローカルのデータベースのデータを消します。データが不要なときだけ使ってください。
