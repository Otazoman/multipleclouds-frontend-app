# multipleclouds-frontend-app

複数クラウドのパイプラインで同じ静的サイトがビルドでき、それぞれのクラウドへ配置できるかを確認するための最小サンプルです。フレームワークと npm 依存パッケージは使っていません。将来的には実際のアプリ（書籍管理）に置き換えます。

画面にはビルドしたコミット（短縮・完全）と Node.js のバージョンを表示します。同じコミットからは、どのクラウドでビルドしても同じ出力になるように作っています（ビルド時刻やクラウド名などの環境依存の値は入れていません）。

インフラは別リポジトリ **cdktn_multicloud_webinfra** で管理しています。

## ローカルでのビルド

Node.js 22 （`.nvmrc` の `22.24.0`）が必要です。

```sh
npm ci
npm test
COMMIT_SHA=$(git rev-parse HEAD) npm run build
```

`COMMIT_SHA` を指定しない場合は `git rev-parse HEAD` の結果を使います。どちらも得られない場合はエラーで止まります。

ビルド結果は `dist/` に出力されます（`dist/index.html`、`dist/style.css`、`dist/app.js`、`dist/version.json`）。`version.json` の中身は `{"commit": "...", "node": "v22.24.0"}` です。

## ブランチと環境

| ブランチ | 対応する環境 | 動作 |
|---|---|---|
| `dev` | dev | dev 環境へデプロイ |
| `staging` | stg | stg 環境へデプロイ |
| `prod` | prod | prod 環境へデプロイ |
| `main` | - | どのパイプラインも起動しない |

トリガーの設定は infrastructure リポジトリ（cdktn_multicloud_webinfra）側で行います。Azure DevOps のパイプラインは `trigger: none` のため、CI のトリガーは infrastructure リポジトリが設定します。

## パイプラインファイルと受け取る変数

| ファイル | クラウド | 実行環境 | 受け取る変数 |
|---|---|---|---|
| `buildspec.yml` | AWS CodeBuild | CodeBuild 標準イメージ | 環境変数 `S3_BUCKET`、`CLOUDFRONT_DISTRIBUTION_ID`（CodeBuild が設定する `CODEBUILD_RESOLVED_SOURCE_VERSION` も使用） |
| `cloudbuild.yaml` | Google Cloud Build | 公式 node イメージ、google-cloud-cli イメージ | トリガーの置換変数 `_GCS_BUCKET`（組み込みの `COMMIT_SHA` も使用） |
| `azure-pipelines.yml` | Azure DevOps | Microsoft-hosted agent（ubuntu-24.04） | パイプライン変数 `STORAGE_ACCOUNT`、サービス接続 `frontend-deploy`（`Build.SourceVersion` も使用） |

各パイプラインは、必要な変数がない場合に分かりやすいエラーメッセージを出して最初の段階で止まります。

- AWS: Node.js のバージョンを確認して `npm ci` を実行し、build フェーズでテスト・ビルドのあと `dist/` を `aws s3 sync --delete` で S3 に同期し、CloudFront の `/*` を無効化します。アップロードは build フェーズ内にあるため、テストかビルドが失敗した場合は配置されません。
- Google Cloud: `gcloud storage rsync dist gs://$_GCS_BUCKET --recursive --delete-unmatched-destination-objects` で配置します。
- Azure: `azcopy sync` で `https://<STORAGE_ACCOUNT>.blob.core.windows.net/$web` に配置します（`--delete-destination=true`）。

Node.js のバージョンは 3 つのパイプラインとも `.nvmrc` の `22.24.0` に固定しています。

## ファイル構成

- `src/` : 画面（`index.html`、`style.css`、`app.js`）。`app.js` の `__COMMIT_SHA__` と `__NODE_VERSION__` がビルド時に置き換えられます。
- `scripts/build.mjs` : ビルドスクリプト（`dist/` の作成、プレースホルダ置換、`version.json` の出力）
- `test/build.test.mjs` : `node:test` によるテスト
- `buildspec.yml`、`cloudbuild.yaml`、`azure-pipelines.yml` : 各クラウドのパイプライン定義
- `package.json`、`package-lock.json`、`.nvmrc` : 依存関係（なし）と Node.js のバージョン
