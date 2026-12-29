# multipleclouds-frontend-app

[日本語](README.ja.md)

A static sample site (React, Vite, TypeScript) that checks one commit can be built
and deployed by the pipelines of three clouds: AWS, Google Cloud and Azure. The
site is a small book management app. Its API is in the backend repository,
[docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md).
Infrastructure is managed in the separate repository **cdktn_multicloud_webinfra**.

## What do you want to do?

| What you want to do | Document |
| --- | --- |
| Run the site on your computer | [Run the site locally](docs/getting-started.md#run-the-site-locally) |
| Check a change (type check, tests, build) | [Check a change](docs/getting-started.md#check-a-change) |
| Log in with the local backend | [Log in with the local backend](docs/getting-started.md#log-in-with-the-local-backend) |
| Deliver a change to dev | [Deliver a change](docs/operations.md#deliver-a-change) |
| Run a pipeline by hand | [Run a pipeline by hand](docs/operations.md#run-a-pipeline-by-hand) |
| Check which version is deployed | [Check which version is deployed](docs/operations.md#check-which-version-is-deployed) |
| Roll back to an earlier version | [Roll back to an earlier version](docs/operations.md#roll-back-to-an-earlier-version) |
| The vulnerability check stopped the pipeline | [When the vulnerability check stops the pipeline](docs/operations.md#when-the-vulnerability-check-stops-the-pipeline) |
| The screen is old, or shows 403 or 502 | [When the screen is old, or shows 403 or 502](docs/operations.md#when-the-screen-is-old-or-shows-403-or-502) |
| Know what each screen does | [docs/screens.md](docs/screens.md) |
| Know the structure, build output and security rules | [docs/architecture.md](docs/architecture.md) |
| Rules for AI-assisted work | [AGENTS.md](AGENTS.md) |
