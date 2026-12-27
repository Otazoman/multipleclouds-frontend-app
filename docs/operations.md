# Operations

[日本語](operations.ja.md)

Procedures for the pipelines and the deployed site. The infrastructure
(buckets, CDN, triggers, variables, response headers) is defined in
`cdktn_multicloud_webinfra`. The local work is in
[getting-started.md](getting-started.md).

## Branches and environments

| Branch | Deploys to | Updated by |
| --- | --- | --- |
| `dev` | dev environment | pull request |
| `staging` | stg environment | pull request |
| `prod` | prod environment | pull request |
| `main` | nothing | pull request (no pipeline starts) |

The triggers are set in the infrastructure repository. The Azure DevOps
pipeline has `trigger: none` in this repository.

## Pipelines and variables

| File | Cloud | Required | Optional |
| --- | --- | --- | --- |
| `buildspec.yml` | AWS CodeBuild | Project variables `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID` | `AUDIT_LEVEL` |
| `cloudbuild.yaml` | Google Cloud Build | Trigger substitution `_GCS_BUCKET` | `_AUDIT_LEVEL` (default `high`, set in the file) |
| `azure-pipelines.yml` | Azure DevOps | Pipeline variable `STORAGE_ACCOUNT`, service connection `frontend-deploy` | `AUDIT_LEVEL` |

Every pipeline does the same steps:

1. Check the variables and the Node.js version (`22.24.0`, from `.nvmrc`).
2. `npm ci`.
3. `npm run audit:prod` (the vulnerability check, below).
4. `npm test`.
5. `npm run build`, with the commit of the build as `COMMIT_SHA`.
6. Upload `dist/` (the last step): the assets first, then the other files, then
   the deletion of files that are not in `dist/`. AWS also invalidates `/*` in
   CloudFront. The exact commands are in the pipeline files and in the
   [README](../README.md#pipeline-files-and-the-variables-they-read).

The upload deletes files that are not in `dist/`. A failed step stops the
pipeline before the upload.

## Caching

The upload sets `Cache-Control` on every object it writes:

- `assets/*` (the file names contain a hash of the content, so a changed file
  gets a new name): `public, max-age=31536000, immutable`.
- All other files, such as `index.html` and `version.json`: `no-cache`. The
  browser checks the server before it uses its copy.

The order keeps `index.html` consistent: the assets are uploaded first, so the
page never refers to an asset that is not there yet. The deletion runs last.

Every deploy writes all files again, including unchanged ones, so an object that
was uploaded before this setting was added also gets the header. The upload
commands are chosen for this: a sync or rsync step can skip an unchanged file
and leave its old header, so those tools run only for the deletion.

## Vulnerability check

`npm run audit:prod` runs `npm audit --omit=dev --audit-level=${AUDIT_LEVEL:-high}`.

- It checks only the dependencies that are shipped (`--omit=dev`). Development
  tools, such as Vite and Vitest, are not checked. They do not run on the site.
- **It stops the pipeline** when a shipped dependency has a vulnerability at or
  above `AUDIT_LEVEL`. The default is `high`, so `high` and `critical` stop it.
- `AUDIT_LEVEL` accepts `info`, `low`, `moderate`, `high` and `critical`. It
  is an optional variable of each pipeline (table above). Do not change it
  without approval: a lower value stops more builds, a higher value lets
  vulnerabilities through.

### When the check fails

1. Read the result (`npm audit --omit=dev` in a local copy). It names the package and the advisory.
2. If a fixed version exists, propose the update of the dependency (a change
   to `package.json` and `package-lock.json`). It needs approval and a pull
   request, then the normal pipeline run.
3. If no fixed version exists yet, the check keeps failing although the code
   did not change. Choose with the owner, and record the decision:
   - Wait for a fixed version. Nothing is deployed meanwhile; the site stays on the last good build.
   - Remove or replace the package if the site does not need it.
   - As a temporary exception only, set `AUDIT_LEVEL` to `critical` in the
     pipeline (this lets `high` through), and set it back to the default
     (remove it) when a fix exists. The change to the pipeline needs approval.

## Rollback

The site is built from a commit. The same commit always gives the same output,
so rolling back means building an earlier commit:

1. Preferred: revert the change on the environment's branch with a pull request
   (`git revert`). The pipeline then builds the reverted state.
2. Quick: start the pipeline of the environment again for the earlier commit
   (in the console or CLI of the cloud, where the cloud lets you choose the commit to build). The commit
   of the build is set as `COMMIT_SHA` and shown in `version.json` and on the page.
3. Check the rollback: open the site, and compare the commit on the page with
   the commit you chose.

Rollback by building an older commit changes the files of the site only. The
delivery settings (headers, buckets, triggers) are not changed by a build.

## Security headers

This repository does not send HTTP headers. The entry of each cloud adds them: the
Content-Security-Policy in [architecture.md](architecture.md), HSTS and others, with
the values in `app/src/config/frontend/securityheaders.ts` of
`cdktn_multicloud_webinfra`. This repository's tests check that the build output fits
the policy, not that the headers are sent. When a page needs something the policy
blocks, change the page first; a change of the policy is made in that repository.
