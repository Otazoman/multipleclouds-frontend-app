# Operations

[日本語](operations.ja.md)

Delivering the site, running the pipelines, and checking what is deployed. The
infrastructure (buckets, CDN, triggers, variables, response headers) is defined in
`cdktn_multicloud_webinfra`. Local work is in [getting-started.md](getting-started.md).

## Deliver a change

**When**: you want a change on the dev environment.

### Basic commands

1. Merge the pull request into `dev`. Where: GitHub. Success: the three pipelines start (AWS CodeBuild, Google Cloud Build, Azure DevOps). A push to `dev` starts all three.
2. Wait until each pipeline finishes. Where: the console of each cloud. Success: each run shows succeeded.
3. Check the deployed version: [Check which version is deployed](#check-which-version-is-deployed).

### If an error occurs

| Message | Cause | Fix |
| --- | --- | --- |
| `ERROR: S3_BUCKET is not set on the CodeBuild project` (or `CLOUDFRONT_DISTRIBUTION_ID`) | The CodeBuild project has no such variable | Set it on the CodeBuild project (in the infrastructure repository) |
| `ERROR: substitution _GCS_BUCKET is empty; set it on the trigger` | The Cloud Build trigger has no `_GCS_BUCKET` | Set it on the trigger (in the infrastructure repository) |
| `ERROR: COMMIT_SHA is empty; it is only set for builds started from a repository` | The build was not started by a trigger from the repository | Start it with the trigger, as in [Run a pipeline by hand](#run-a-pipeline-by-hand) |
| `ERROR: pipeline variable STORAGE_ACCOUNT is not set` | The Azure DevOps pipeline has no `STORAGE_ACCOUNT` | Set it on the pipeline |
| `ERROR: azcopy is not installed on this agent` | The Azure agent has no azcopy | Check the agent image (`ubuntu-24.04` in `azure-pipelines.yml`) |
| `ERROR: node is v..., expected v22.24.0 (see .nvmrc)` | The Node.js of the build does not match `.nvmrc` | Make the build use `22.24.0`. Do not change the version without approval |
| The audit step fails | A shipped package has a vulnerability at or above `AUDIT_LEVEL` | [When the vulnerability check stops the pipeline](#when-the-vulnerability-check-stops-the-pipeline) |
| The test step fails | The change breaks a test | Fix the code. Do not change the test to make it pass |

### Notes

- Branches: `dev` deploys to the dev environment. The `staging` and `prod` branches do not exist yet, so they deploy nothing. `main` starts no pipeline.
- The triggers are set in the infrastructure repository. The Azure DevOps pipeline has `trigger: none` in this repository.
- The upload is the last step. A failed step before it stops the pipeline, and the site stays on the last good build. Upload details: [Pipelines and variables](#pipelines-and-variables).

## Run a pipeline by hand

**When**: you need a new build of `dev` without a new commit, or a push did not start the pipeline.

### Basic commands

1. AWS. Where: AWS CloudShell.
   ```sh
   aws codebuild start-build --project-name multicloud-aws-frontend-cicd-feweb --source-version dev --region ap-northeast-1
   ```
   Success: the output contains `"build"` with an `"id"`. The build then runs in the CodeBuild console.
2. Google Cloud. Where: Google Cloud Shell.
   ```sh
   gcloud builds triggers run multicloud-google-fe-cicd-feweb --region=asia-northeast1 --branch=dev
   ```
   Success: a new build appears in the Cloud Build history.
3. Azure. Where: Azure DevOps. Open Pipelines, then `multicloud-azure-frontend-cicd-feweb`, then Run pipeline. Select the branch `dev` and run it. Success: a new run appears and ends as succeeded.

### If an error occurs

| Message | Cause | Fix |
| --- | --- | --- |
| Azure login is refused when a script starts the Azure pipeline | Azure DevOps refuses the login used by scripts to run pipelines | Use step 3 (the Azure DevOps screen) |
| `The required property [project] is not currently set.` | The host has no Google Cloud project set | Run the command in Google Cloud Shell, where the project is set. On another host, run `gcloud config set project <project-id>` first |
| The build stops with an error from [the table above](#deliver-a-change) | The variables or the code are not ready | Look up the message in that table |

### Notes

- The commands start the same pipelines as a push to `dev`. They build the latest commit of `dev`.

## Check which version is deployed

**When**: after a deploy, or when the page does not show the change you expect.

### Basic commands

1. Open the site and look at the footer. Where: browser. Success: `コミット（完全）` shows the commit you expect (the tip of `dev`). `クラウド` shows the cloud that answered.
2. Open `https://<サイト>/version.json`. Where: browser. Success: the response is `{"commit": "<SHA>", "node": "v22.24.0"}`.
3. Compare the SHA with the tip of `dev`. Where: host, in a clone of the repository. Success: the same SHA.
   ```sh
   git fetch
   git rev-parse origin/dev
   ```

### If an error occurs

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| The footer shows `確認中` for a long time | `version.json` or `/api/healthz` does not answer | Open `version.json` as in step 2. For the API part, see [When the screen is old, or shows 403 or 502](#when-the-screen-is-old-or-shows-403-or-502) |
| The footer shows `不明` | The value cannot be read | Same as above |
| The commit is older than expected | The pipeline has not finished, or it failed | Check the pipeline run. If it failed, see [Deliver a change](#deliver-a-change) |

### Notes

- The commit shown is the one the build was started from (`COMMIT_SHA`).
- `index.html` and `version.json` are served with `no-cache`, so a new deploy shows at the next reload. See [Caching](#caching).

## Roll back to an earlier version

**When**: the deployed version must be replaced by an earlier commit.

### Basic commands

1. Preferred: revert the change with a pull request. Where: a clone of the repository, then GitHub. Make a commit that reverts the change (`git revert <commit>`), open a pull request into `dev`, and merge it. Success: the pipeline builds the reverted state, and the footer shows the revert commit after the deploy.
2. Quick: start the pipeline again for the earlier commit, in the console or CLI of the cloud, where the cloud lets you choose the commit to build. Success: the footer shows the SHA of the earlier commit.
3. Check the result: [Check which version is deployed](#check-which-version-is-deployed).

### If an error occurs

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| The footer still shows the newer commit | The pipeline has not finished, or it failed | Check the pipeline run. If it failed, see [Deliver a change](#deliver-a-change) |

### Notes

- A rollback changes only the files of the site. Headers, buckets and triggers are not changed by a build.

## When the vulnerability check stops the pipeline

**When**: `npm run audit:prod` fails in a pipeline run.

### Basic commands

1. Read the result. Where: a local copy of the repository.
   ```sh
   npm ci
   npm audit --omit=dev
   ```
   Success: the output names the package and the advisory. The pipeline log shows the same result.
2. If a fixed version exists, propose the update of the package (a change to `package.json` and `package-lock.json`). Where: a pull request. This needs approval. After it is merged, run the pipeline again ([Deliver a change](#deliver-a-change)).
3. If no fixed version exists yet, choose with the owner and record the decision:
   - Wait for a fixed version. Nothing is deployed meanwhile, and the site stays on the last good build.
   - Remove or replace the package, if the site does not need it.
   - As a temporary exception only: set `AUDIT_LEVEL` to `critical` in the pipeline, so that `high` passes. Set it back to the default (remove the variable) when a fix exists. This change needs approval.

### If an error occurs

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| The audit step fails | A shipped package has a vulnerability at or above `AUDIT_LEVEL` (default `high`) | Steps 1 to 3 |
| The audit step still fails after the code is fixed | The check does not depend on the code. No fixed version exists yet | Step 3 |

### Notes

- Only the shipped packages are checked (`--omit=dev`). Development tools, such as Vite and Vitest, are not checked, because they do not run on the site.
- `AUDIT_LEVEL` accepts `info`, `low`, `moderate`, `high` and `critical`. A lower value stops more builds. A higher value lets more vulnerabilities through. Do not change it without approval.

## When the screen is old, or shows 403 or 502

**When**: the page shows an old version, or a request answers `403` or `502`.

### Basic commands

1. Reload the page without the cache. Where: browser. Success: the footer shows the commit you expect. Windows and Linux: `Ctrl`+`Shift`+`R`. macOS: `Cmd`+`Shift`+`R`.
2. If the footer is still old, check the version: [Check which version is deployed](#check-which-version-is-deployed).
3. If a request answers `502`, open `https://<サイト>/api/healthz`. Where: browser. Success: the response shows `status`, `cloud` and `version`.

### If an error occurs

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| The page shows an old version | The deploy has not finished, or the browser keeps an old copy | Steps 1 and 2 |
| `403` with an HTML page after text is typed into a form | The Azure WAF blocks text that looks like an attack (for example `<script>`, SQL words, `../../etc/passwd`, `$(whoami)`). This is the intended behavior, not a fault | Remove the text that is blocked |
| `{"status":"forbidden"}` with `403` on login or another `POST` | The API refuses a `POST` whose `Origin` is not the allowed one. On all three clouds the allowed origin is the public name, so the per-cloud names cannot log in | Open the public name `https://feweb.tohonokai.com`. With `curl`, send `-H 'Origin: https://feweb.tohonokai.com'` |
| `403` or `429` after many requests in a short time | The rate limit of the entry is reached (only when the WAF is on). AWS and Google answer `429`, Azure answers `403` | Wait a few minutes, then try again |
| `502` from the Azure entry, right after a new environment is built | The first frontend pipeline has not run yet, so no site is deployed | Run the pipeline ([Run a pipeline by hand](#run-a-pipeline-by-hand)) |
| `502` | The entry cannot reach the API of that cloud, or the API does not answer | Open `/api/healthz` (step 3). If it does not answer, check the API of that cloud, and the entry in the infrastructure repository |

### Notes

- The footer shows which cloud answered (`クラウド`). Each cloud has its own site and API.
- The WAF settings are in `src/config/shared/waf.ts` of the infrastructure repository. They are off by default.

## Pipelines and variables

| File | Cloud | Required | Optional |
| --- | --- | --- | --- |
| `buildspec.yml` | AWS CodeBuild | Project variables `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID` | `AUDIT_LEVEL` |
| `cloudbuild.yaml` | Google Cloud Build | Trigger substitution `_GCS_BUCKET` | `_AUDIT_LEVEL` (default `high`, set in the file) |
| `azure-pipelines.yml` | Azure DevOps | Pipeline variable `STORAGE_ACCOUNT`, service connection `frontend-deploy` | `AUDIT_LEVEL` |

Every pipeline does the same steps:

1. Check the variables and the Node.js version (`22.24.0`, from `.nvmrc`).
2. `npm ci`.
3. `npm run audit:prod` (see [the vulnerability check](#when-the-vulnerability-check-stops-the-pipeline)).
4. `npm test`.
5. `npm run build`, with the commit of the build as `COMMIT_SHA`.
6. Upload `dist/`: first the assets, then the other files, then the deletion of files that are not in `dist/`. AWS also invalidates `/*` in CloudFront. The exact commands are in the pipeline files.

AWS runs the tests and the upload in the build phase, so nothing is deployed when a test or the build fails.

## Caching

The upload sets `Cache-Control` on every object it writes:

- `assets/*` (the file names contain a hash of the content, so a changed file gets a new name): `public, max-age=31536000, immutable`.
- All other files, such as `index.html` and `version.json`: `no-cache`. The browser checks the server before it uses its copy.

The assets are uploaded first, so `index.html` never refers to an asset that is not there yet. The deletion runs last.

Every deploy writes all files again, so an object uploaded before this setting was added also gets the header. The deletion is the only step that skips unchanged files.

## Security headers

This repository does not send HTTP headers. The entry of each cloud adds them, including the Content-Security-Policy in [architecture.md](architecture.md). The values are in `app/src/config/frontend/securityheaders.ts` of `cdktn_multicloud_webinfra`. The tests of this repository check that the build output fits the policy, not that the headers are sent. When a page needs something the policy blocks, change the page first. Change the policy in the infrastructure repository.
