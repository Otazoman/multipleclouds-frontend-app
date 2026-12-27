# multipleclouds-frontend-app

[English](README.md)

静的サイトです。複数クラウドのパイプラインで同じサイトがビルドでき、それぞれのクラウドへ配置できることを確かめるために作りました。React、Vite、TypeScript（strict）で作っています。書籍管理の小さなアプリで、ログイン、本の一覧、本の作成と編集（貸し出しを含む）の画面があります。API はバックエンドリポジトリにあり、[docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md) に書いています。

同じコミットからは、どのクラウドでビルドしても同じ出力になるように作っています。ビルド時刻やクラウド名などの環境依存の値は入れていません。コミットは `dist/version.json` に書き出し、画面はそれを実行時に読みます。

インフラは別リポジトリ **cdktn_multicloud_webinfra** で管理しています。

## ドキュメント

| ファイル | 内容 |
|---|---|
| [docs/getting-started.ja.md](docs/getting-started.ja.md) | 準備、ローカルでの開発（Vite とバックエンドの compose）、最初のログイン、テスト |
| [docs/screens.ja.md](docs/screens.ja.md) | 画面：ログイン、本の一覧、作成と編集、メッセージ、フッター |
| [docs/architecture.ja.md](docs/architecture.ja.md) | 構成、ビルドの出力、セキュリティの規則、API との関係 |
| [docs/operations.ja.md](docs/operations.ja.md) | ブランチと環境、パイプラインと変数、脆弱性の検査、ロールバック |
| [AGENTS.md](AGENTS.md) | AI 支援の開発規則（英語。正の文書） |

## ローカルでの開発とビルド

Node.js 22 （`.nvmrc` の `22.24.0`）が必要です。

```sh
npm ci
npm run typecheck
npm test
COMMIT_SHA=$(git rev-parse HEAD) npm run build
npm run dev
```

- `npm run build` は型チェックのあと Vite でビルドし、`dist/` に出力します。
- `COMMIT_SHA` を指定しない場合は `git rev-parse HEAD` の結果を使います。どちらも得られない場合はエラーで止まります。
- `npm run dev` は開発サーバー（http://localhost:5173）を起動します。`/api` はバックエンドのローカルの API へ転送します（詳しくは [docs/getting-started.ja.md](docs/getting-started.ja.md)）。
- `npm run audit:prod` は本番で使う依存の脆弱性を検査します（[docs/operations.ja.md](docs/operations.ja.md)）。

ビルド結果は `dist/` に出力されます（`dist/index.html`、`dist/assets/`、`dist/version.json`）。`version.json` の中身は `{"commit": "...", "node": "v22.24.0"}` です。

## ブランチと環境

| ブランチ | 対応する環境 | 動作 |
|---|---|---|
| `dev` | dev | dev 環境へデプロイ |
| `staging` | stg | stg 環境へデプロイ |
| `prod` | prod | prod 環境へデプロイ |
| `main` | - | どのパイプラインも起動しない |

トリガーの設定は infrastructure リポジトリ（cdktn_multicloud_webinfra）側で行います。Azure DevOps のパイプラインは `trigger: none` のため、CI のトリガーは infrastructure リポジトリが設定します。詳しくは [docs/operations.ja.md](docs/operations.ja.md) を参照してください。

## パイプラインファイルと受け取る変数

| ファイル | クラウド | 実行環境 | 受け取る変数 |
|---|---|---|---|
| `buildspec.yml` | AWS CodeBuild | CodeBuild 標準イメージ | 環境変数 `S3_BUCKET`、`CLOUDFRONT_DISTRIBUTION_ID`（CodeBuild が設定する `CODEBUILD_RESOLVED_SOURCE_VERSION` も使用）、任意の `AUDIT_LEVEL` |
| `cloudbuild.yaml` | Google Cloud Build | 公式 node イメージ、google-cloud-cli イメージ | トリガーの置換変数 `_GCS_BUCKET`（組み込みの `COMMIT_SHA` も使用）、任意の `_AUDIT_LEVEL` |
| `azure-pipelines.yml` | Azure DevOps | Microsoft-hosted agent（ubuntu-24.04） | パイプライン変数 `STORAGE_ACCOUNT`、サービス接続 `frontend-deploy`（`Build.SourceVersion` も使用）、任意の `AUDIT_LEVEL` |

各パイプラインは、必要な変数がない場合に分かりやすいエラーメッセージを出して最初の段階で止まります。

- すべてのパイプライン: Node.js のバージョンを確認して `npm ci` を実行し、続けて `npm run audit:prod` で脆弱性を検査します。検査に失敗すると、そこで止まります。
- AWS: build フェーズでテスト・ビルドのあと、`dist/assets` とそのほかのファイルを `aws s3 cp` で S3 にコピーし、`dist/` にないオブジェクトを `aws s3 sync --delete --size-only` で削除して、CloudFront の `/*` を無効化します。アップロードは build フェーズ内にあるため、テストかビルドが失敗した場合は配置されません。
- Google Cloud: `dist/assets` を `gcloud storage cp` で、そのほかのファイルを `gcloud storage cp` で配置したあと、`dist/` にないオブジェクトを `gcloud storage rsync --delete-unmatched-destination-objects --checksums-only` で削除します。
- Azure: `dist/assets`、そのほかのファイルの順に `azcopy copy` で `https://<STORAGE_ACCOUNT>.blob.core.windows.net/$web` に配置したあと、`azcopy sync --delete-destination=true --compare-hash=MD5` で `dist/` にない blob を削除します。

どのアップロードも `Cache-Control` を設定します。詳しくは [運用の文書のキャッシュ](docs/operations.ja.md#キャッシュ) を見てください。

Node.js のバージョンは 3 つのパイプラインとも `.nvmrc` の `22.24.0` に固定しています。

## ファイル構成

- `index.html`、`src/` : アプリ。`src/App.tsx`（セッション、ハッシュによる画面の切り替え、フッター）、`src/screens/`（画面ごとに 1 ファイル）、`src/components/`（フッター、ダイアログ、リンク）、`src/api/`（`fetch` の通信、答えの確認、ログインと本の呼び出し）、`src/lib/`（日付、検索、入力の確認、読んだ本の記憶、ルート、冪等キー）、`src/build-info.ts`（`version.json`）、`src/site.css`
- `plugins/version-json.ts` : `dist/version.json` を書き出す Vite のプラグイン
- `vite.config.ts`、`tsconfig.json` : Vite と TypeScript の設定
- `__tests__/` : Vitest によるテスト（ビルドの出力、`version.json`、アプリ、`__tests__/support/` の偽の API を使う画面のテスト）
- `buildspec.yml`、`cloudbuild.yaml`、`azure-pipelines.yml` : 各クラウドのパイプライン定義
- `AGENTS.md`、`CLAUDE.md`、`docs/` : 開発規則と文書
- `package.json`、`package-lock.json`、`.nvmrc` : 依存関係（固定版）と Node.js のバージョン
