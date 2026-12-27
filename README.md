# multipleclouds-frontend-app

[日本語](README.ja.md)

A static sample site, built with React, Vite and TypeScript (strict). It checks
that the same site builds in the pipelines of three clouds and can be deployed
to each of them. The site is a small book management app: a login, a list of
books, and screens to create and edit books, with lending. The API is in the
backend repository, [docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md).

The same commit gives the same output whichever cloud builds it: the build
has no build time, cloud name or other environment value. The commit is
written to `dist/version.json`, which the page reads at run time.

Infrastructure is managed in the separate repository **cdktn_multicloud_webinfra**.

## Documentation

| File | Contents |
|---|---|
| [docs/getting-started.md](docs/getting-started.md) | Prerequisites, local development (Vite and the backend's compose), a first login, tests |
| [docs/screens.md](docs/screens.md) | The screens: login, book list, create and edit, messages, footer |
| [docs/architecture.md](docs/architecture.md) | Structure, build output, security rules, relation to the API |
| [docs/operations.md](docs/operations.md) | Branches and environments, pipelines and variables, vulnerability check, rollback |
| [AGENTS.md](AGENTS.md) | Rules for AI-assisted work (the source of truth) |

## Local development and build

Node.js 22 (`22.24.0` in `.nvmrc`) is required.

```sh
npm ci
npm run typecheck
npm test
COMMIT_SHA=$(git rev-parse HEAD) npm run build
npm run dev
```

- `npm run build` type-checks, then builds with Vite into `dist/`.
- Without `COMMIT_SHA`, the build uses `git rev-parse HEAD`. If neither gives a commit, the build stops with an error.
- `npm run dev` starts the dev server at http://localhost:5173. It forwards `/api` to a local API of the backend (see [docs/getting-started.md](docs/getting-started.md)).
- `npm run audit:prod` checks the production dependencies for known vulnerabilities (see [docs/operations.md](docs/operations.md)).

The build writes `dist/index.html`, `dist/assets/` and `dist/version.json`. The
content of `version.json` is `{"commit": "...", "node": "v22.24.0"}`.

## Branches and environments

| Branch | Environment | Behavior |
|---|---|---|
| `dev` | dev | Deploys to the dev environment |
| `staging` | stg | Deploys to the stg environment |
| `prod` | prod | Deploys to the prod environment |
| `main` | - | No pipeline starts |

The triggers are set in the infrastructure repository (cdktn_multicloud_webinfra). The Azure DevOps pipeline has `trigger: none`, so the infrastructure repository sets its CI trigger. See [docs/operations.md](docs/operations.md).

## Pipeline files and the variables they read

| File | Cloud | Runs on | Variables read |
|---|---|---|---|
| `buildspec.yml` | AWS CodeBuild | CodeBuild standard image | Environment variables `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID` (and `CODEBUILD_RESOLVED_SOURCE_VERSION`, set by CodeBuild); optional `AUDIT_LEVEL` |
| `cloudbuild.yaml` | Google Cloud Build | Official node image, google-cloud-cli image | Trigger substitution `_GCS_BUCKET` (and the built-in `COMMIT_SHA`); optional `_AUDIT_LEVEL` |
| `azure-pipelines.yml` | Azure DevOps | Microsoft-hosted agent (ubuntu-24.04) | Pipeline variable `STORAGE_ACCOUNT`, service connection `frontend-deploy` (and `Build.SourceVersion`); optional `AUDIT_LEVEL` |

Each pipeline stops at the first step when a required variable is missing, with a clear message.

- All pipelines: check the Node.js version, run `npm ci`, then run `npm run audit:prod`. A failed check stops the pipeline there.
- AWS: after the tests and the build in the build phase, copies `dist/assets` and then the other files of `dist/` to S3 with `aws s3 cp`, deletes the objects that are not in `dist/` with `aws s3 sync --delete --size-only`, and invalidates `/*` in CloudFront. The upload is in the build phase, so nothing is deployed if the tests or the build fail.
- Google Cloud: copies `dist/assets` with `gcloud storage cp`, then the other files of `dist/` with `gcloud storage cp`, then deletes the objects that are not in `dist/` with `gcloud storage rsync --delete-unmatched-destination-objects --checksums-only`.
- Azure: `azcopy copy` for `dist/assets`, then for the other files, both to `https://<STORAGE_ACCOUNT>.blob.core.windows.net/$web`, then `azcopy sync --delete-destination=true --compare-hash=MD5` to delete the blobs that are not in `dist/`.

Each upload sets `Cache-Control`; see [Caching in the operations guide](docs/operations.md#caching).

All three pipelines pin Node.js to `22.24.0` from `.nvmrc`.

## Files

- `index.html`, `src/`: the app. `src/App.tsx` (session, hash routing, footer host), `src/screens/` (one file per screen), `src/components/` (footer, dialog, link), `src/api/` (the `fetch` client, the answer checks, auth and book calls), `src/lib/` (dates, search, validation, memory of books, route, idempotency keys), `src/build-info.ts` (`version.json`), `src/site.css`
- `plugins/version-json.ts`: the Vite plugin that writes `dist/version.json`
- `vite.config.ts`, `tsconfig.json`: Vite and TypeScript settings
- `__tests__/`: Vitest tests (build output, `version.json`, the app, the screens against a fake API in `__tests__/support/`)
- `buildspec.yml`, `cloudbuild.yaml`, `azure-pipelines.yml`: the pipelines of the three clouds
- `AGENTS.md`, `CLAUDE.md`, `docs/`: development rules and documentation
- `package.json`, `package-lock.json`, `.nvmrc`: dependencies (exact versions) and the Node.js version
