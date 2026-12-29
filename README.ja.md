# multipleclouds-frontend-app

[English](README.md)

同じコミットを、3 つのクラウド（AWS、Google Cloud、Azure）のパイプラインでビルドし、配信できることを確かめるための静的なサンプルサイトです。React、Vite、TypeScript で作っています。書籍管理の小さなアプリです。API はバックエンドのリポジトリにあり、[docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md) に書いています。
インフラは別のリポジトリ **cdktn_multicloud_webinfra** で管理しています。

## やりたいこと → 文書

| やりたいこと | 文書 |
| --- | --- |
| 手元でサイトを動かす | [手元で動かす](docs/getting-started.ja.md#手元で動かす) |
| 変更を確かめる（型チェック、テスト、ビルド） | [変更を確かめる](docs/getting-started.ja.md#変更を確かめる) |
| ローカルのバックエンドでログインする | [ローカルのバックエンドでログインする](docs/getting-started.ja.md#ローカルのバックエンドでログインする) |
| 変更を dev へ配信する | [変更を配信する](docs/operations.ja.md#変更を配信する) |
| パイプラインを手で実行する | [パイプラインを手で実行する](docs/operations.ja.md#パイプラインを手で実行する) |
| どの版が配信されているか確認する | [どの版が配信されているか確認する](docs/operations.ja.md#どの版が配信されているか確認する) |
| 前の版に戻す | [前の版に戻す](docs/operations.ja.md#前の版に戻す) |
| 脆弱性の検査でパイプラインが止まった | [脆弱性の検査で止まったとき](docs/operations.ja.md#脆弱性の検査で止まったとき) |
| 画面が古い、または 403・502 が出る | [画面が古い、403、502のとき](docs/operations.ja.md#画面が古い403502のとき) |
| 画面ごとの動作を知りたい | [docs/screens.ja.md](docs/screens.ja.md) |
| 構成、ビルドの出力、セキュリティの規則を知りたい | [docs/architecture.ja.md](docs/architecture.ja.md) |
| AI 支援の開発規則 | [AGENTS.md](AGENTS.md) |
