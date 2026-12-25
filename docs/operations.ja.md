# 運用

[English](operations.md)

パイプラインと、配信されたサイトの手順です。インフラ（バケット、CDN、トリガー、変数、レスポンスのヘッダー）は `cdktn_multicloud_webinfra` で定義しています。ローカルでの作業は [getting-started.ja.md](getting-started.ja.md) を参照してください。

## ブランチと環境

| ブランチ | デプロイ先 | 更新の方法 |
| --- | --- | --- |
| `dev` | dev 環境 | プルリクエスト |
| `staging` | stg 環境 | プルリクエスト |
| `prod` | prod 環境 | プルリクエスト |
| `main` | なし | プルリクエスト（どのパイプラインも起動しない） |

トリガーは infrastructure リポジトリで設定します。Azure DevOps のパイプラインは、このリポジトリでは `trigger: none` です。

## パイプラインと変数

| ファイル | クラウド | 必須 | 任意 |
| --- | --- | --- | --- |
| `buildspec.yml` | AWS CodeBuild | プロジェクトの変数 `S3_BUCKET`、`CLOUDFRONT_DISTRIBUTION_ID` | `AUDIT_LEVEL` |
| `cloudbuild.yaml` | Google Cloud Build | トリガーの置換変数 `_GCS_BUCKET` | `_AUDIT_LEVEL`（既定は `high`、ファイルに書いてあります） |
| `azure-pipelines.yml` | Azure DevOps | パイプライン変数 `STORAGE_ACCOUNT`、サービス接続 `frontend-deploy` | `AUDIT_LEVEL` |

どのパイプラインも、次の順で実行します。

1. 変数と Node.js のバージョンを確かめる（`22.24.0`、`.nvmrc` から）。
2. `npm ci`。
3. `npm run audit:prod`（脆弱性の検査。下で説明します）。
4. `npm test`。
5. `npm run build`。ビルドするコミットを `COMMIT_SHA` として渡します。
6. `dist/` をアップロードします（最後の段階）。AWS は `aws s3 sync --delete` と、CloudFront の `/*` の無効化。Google Cloud は `gcloud storage rsync --delete-unmatched-destination-objects`。Azure は `azcopy sync --delete-destination=true`。

アップロードは、`dist/` にないファイルを削除します。途中の段階が失敗すると、アップロードの前にパイプラインが止まります。

## 脆弱性の検査

`npm run audit:prod` は `npm audit --omit=dev --audit-level=${AUDIT_LEVEL:-high}` を実行します。

- 配信されるパッケージ（`--omit=dev`）だけを検査します。Vite や Vitest などの開発用のツールは検査しません。これらはサイトの中では動かないからです。
- 配信されるパッケージに、`AUDIT_LEVEL` 以上の脆弱性があると、**パイプラインは止まります**。既定は `high` なので、`high` と `critical` で止まります。
- `AUDIT_LEVEL` に指定できるのは `info`、`low`、`moderate`、`high`、`critical` です。各パイプラインの任意の変数です（上の表）。承認なしに変えてはいけません。値を下げると止まる回数が増え、上げると脆弱性が通りやすくなります。

### 検査が失敗したとき

1. 結果を読みます（手元のコピーで `npm audit --omit=dev`）。パッケージ名と勧告が表示されます。
2. 修正版があるなら、パッケージの更新を提案します（`package.json` と `package-lock.json` の変更）。承認が必要で、プルリクエストを作り、通常どおりパイプラインを実行します。
3. まだ修正版がないなら、コードを変えなくても検査は失敗し続けます。管理者と相談して決め、理由を記録します。
   - 修正版を待ちます。その間はデプロイされず、前回の正しいビルドのサイトが残ります。
   - サイトが使っていないなら、パッケージを外すか置き換えます。
   - 一時的な例外としてだけ、パイプラインの `AUDIT_LEVEL` を `critical` にします（`high` が通るようになります）。修正版が出たら、既定に戻します（変数を削除します）。パイプラインの変更は承認が必要です。

## ロールバック

サイトは、コミットからビルドされます。同じコミットは常に同じ出力になるので、ロールバックは以前のコミットをビルドすることです。

1. 推奨: 環境のブランチで、変更をプルリクエストで打ち消します（`git revert`）。パイプラインは打ち消した状態をビルドします。
2. 手早く行うなら: 以前のコミットを選んで、そのクラウドの環境のパイプラインを再実行します（コンソールまたは CLI で、ビルドするコミットを選べる場合）。ビルドのコミットは `COMMIT_SHA` として渡され、`version.json` と画面に表示されます。
3. 確かめる: サイトを開き、画面のコミットが選んだコミットと一致するかを見ます。

以前のコミットをビルドするロールバックは、サイトのファイルだけを変えます。配信の設定（ヘッダー、バケット、トリガー）はビルドでは変わりません。

## セキュリティのヘッダー

このリポジトリは HTTP のヘッダーを送りません。各クラウドの入口が、[architecture.ja.md](architecture.ja.md) の Content-Security-Policy や HSTS などを付けます。値は `cdktn_multicloud_webinfra` の `app/src/config/frontend/securityheaders.ts` にあります。このリポジトリのテストが確かめるのは、ビルドの出力がポリシーに合うことです。ヘッダーが実際に送られることは確かめません。ポリシーで止まるものが画面に必要になったら、まず画面の作りを見直します。ポリシーを変える場合は、インフラのリポジトリで変えます。
