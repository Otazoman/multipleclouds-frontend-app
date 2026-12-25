# AI Development Rules

`CLAUDE.md` and `docs/ai/PROJECT_RULES.md` point here. This file is the single
source of truth for AI-assisted work in this repository.

## 1. Project Overview

A static React sample site (React, Vite, TypeScript) that checks the build
and deployment pipelines of three clouds: AWS (CodeBuild), Google Cloud
(Cloud Build) and Azure (Azure DevOps).

- The site shows the commit it was built from and the Node.js version. Those
  values come from `version.json`, which the build writes next to the page.
- The site has the book management screens (login, book list, create and edit,
  lending; `docs/screens.md`). They call the book API, which is documented in
  the backend repository (`docs/books-app.md` of
  https://github.com/Otazoman/multipleclouds-api-app). Do not repeat the API here.
- Infrastructure (buckets, CDN, storage accounts, pipelines' triggers and
  variables, the delivery headers) is defined in the separate repository
  `cdktn_multicloud_webinfra`. Do not assume infrastructure details; read that
  repository or ask.

See `docs/architecture.md` for the design.

## 2. Language and Communication

- Reason and investigate in English.
- Write user-facing explanations, reports, questions and proposals in
  Japanese unless the user asks otherwise. Code, commands, identifiers and
  file paths stay in their original form.
- Separate confirmed facts from assumptions; state uncertainty explicitly.
- Source code, comments and JSDoc are in English.
- Documentation for humans is kept in English (`*.md`) and Japanese
  (`*.ja.md`). Update both in the same change. Files for AI only (this file,
  `CLAUDE.md`, `docs/ai/`) are English only.

## 3. Core Principles

### 3.1 Investigate before changing

Read the relevant code, configuration, pipeline files and documentation before
proposing a change. Never invent configuration values, APIs, library behavior,
cloud service behavior or existing behavior. If something cannot be
confirmed, say so and ask.

### 3.2 Preserve existing design

Keep the existing architecture, conventions and file layout. Do not refactor,
rename, restructure, modernize or replace dependencies unless it is required
by the request or explicitly approved.

### 3.3 Better practices

When a better design is identified, explain the current approach, the
problem, the proposal, affected files, alternatives and trade-offs, then wait
for explicit approval. Finding a better solution does not authorize the change.

## 4. Change Approval Policy

Explicit user approval is required before non-trivial changes involving:

- architecture or the page structure (screens, routing, data flow)
- the API calls (the paths the site uses, the request and response shapes)
- the build output and its contract (`dist/` layout, `version.json`)
- security headers, the Content-Security-Policy and the rules in section 6
- authentication or sessions in the browser
- configuration (environment variables) or their defaults, including
  `API_PROXY_TARGET` and `AUDIT_LEVEL`
- dependencies (adding, removing, upgrading), including the Node.js version
- CI/CD files (`buildspec.yml`, `cloudbuild.yaml`, `azure-pipelines.yml`)
- anything that deploys, uploads or changes a deployed environment
- destructive or hard-to-revert operations

Do not implement first and ask later.

## 5. Minimal Change Policy

Make the smallest change that solves the request. Do not modify unrelated
files, reformat untouched code, or combine unrelated improvements. Report
other findings separately.

## 6. Build Output and Security Rules

The site is served as static files. These rules keep it safe to serve.

- Content-Security-Policy (sent by the entry of each cloud; set in
  `cdktn_multicloud_webinfra`, `app/src/config/frontend/securityheaders.ts`):
  `default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`
- The built `index.html` has no inline `<script>` or `<style>`, no `style=`
  attributes and no event handler attributes. Load scripts and styles from
  files (`src/*.tsx`, `src/*.css`).
- No `eval`, no `new Function`, no `data:` URIs (`build.assetsInlineLimit` is
  `0`), no external URLs in the page or the CSS.
- Do not use `dangerouslySetInnerHTML`, `innerHTML` or `document.write`.
- No source maps in `dist/` (`build.sourcemap` is `false`).
- `VITE_` variables are published in the bundle. Put only public values in
  them. Never put secrets, tokens, passwords, account or subscription IDs,
  or private endpoints in them.
- The commit is not in the bundle. It is only in `dist/version.json`, which
  the page reads at run time. The same commit must give byte-identical output:
  no build time, no cloud name, no random values in the build.
- `dist/` is generated. Never edit it by hand.

## 7. Project Structure

| Path | Contents |
| --- | --- |
| `index.html` | The page shell (Vite entry): the mount point and the `<noscript>` text |
| `src/main.tsx` | React entry: mounts `App` and imports the CSS |
| `src/App.tsx` | The app shell: session start, hash routing, notices, the screen shown, the footer |
| `src/app-context.ts` | Values shared by the screens (user, book memory, list cache, navigation, session end) |
| `src/screens/` | One component file per screen: login, book list, book form |
| `src/components/` | Footer, confirmation dialog, in-app link |
| `src/api/` | `fetch` client, checks of the answers' shape, auth and book calls |
| `src/lib/` | Dates, search (ilike escaping), validation, book memory, routes, idempotency keys, list cache |
| `src/build-info.ts` | Reads and validates `version.json` at run time |
| `src/site.css` | The page styles (light and dark colors) |
| `plugins/version-json.ts` | Vite plugin: writes `version.json` at build time (commit from `COMMIT_SHA` or `git rev-parse HEAD`); serves it in `vite dev` |
| `vite.config.ts` | Vite settings: dev server (port 5173, `/api` proxy), build (CSP rules), Vitest |
| `tsconfig.json` | TypeScript settings (strict) for `src/`, `__tests__/`, `plugins/` and `vite.config.ts` |
| `__tests__/` | Vitest tests: build output (including the CSP rules), `version.json`, the app and the screens (against a fake API in `__tests__/support/`) |
| `docs/` | Human documentation (English + Japanese) |
| `docs/ai/` | AI rules pointer (`PROJECT_RULES.md`) |
| `buildspec.yml`, `cloudbuild.yaml`, `azure-pipelines.yml` | The three pipelines |
| `.nvmrc` | Node.js version (`22.24.0`), used by the pipelines |

## 8. Coding Standards

- TypeScript `strict`; keep `npm run typecheck` clean. No `any` unless it is
  documented in a comment.
- React function components. No class components.
- Keep the app small: no state library, no router library. Screens switch with
  the URL hash (`#/books`, `#/books/new`, `#/books/<id>`), as described in
  `docs/architecture.md`.
- Call the API with `fetch`. Do not add a GraphQL client.
- Validate every value that comes from outside the bundle (the response of
  `version.json`, the API responses in `src/api/shapes.ts`) before showing it.
- Show text as text: React escapes it. Do not build HTML strings.
- Follow the existing style: arrow functions for module-level helpers, short
  English comments that explain why, not what.

## 9. Dependencies

Do not add, remove or upgrade packages without approval. Pin exact versions
(no `^` or `~`) in `package.json`. Commit `package-lock.json` changes together
with `package.json`. Keep the runtime dependencies to what the page needs
(`react`, `react-dom`).

`npm run audit:prod` (`npm audit --omit=dev --audit-level=${AUDIT_LEVEL:-high}`)
runs in every pipeline after `npm ci`. What to do when it fails is in
`docs/operations.md`.

## 10. Testing and Validation

- Run `npm run typecheck`, `npm test` and `npm run build` after code changes.
- Add or update tests for changed behavior. Do not weaken, skip or delete
  tests to make them pass, and do not change the CSP rules in the tests to
  make them pass.
- The build tests check the output: the files, `version.json`, the same output
  for the same commit, and the rules in section 6.
- For changes to the page, check it in a browser or with a static server that
  sends the CSP header (`docs/getting-started.md`).
- If validation cannot be performed, say why.

## 11. Secrets

Never commit or print passwords, keys, tokens, account IDs, subscription IDs
or ARNs. `.env*` and `dist/` are ignored by git; keep it that way. Nothing in
this repository is secret: anything that ends up in the bundle is public.

## 12. Git

Do not commit, push, reset, rebase or rewrite history without explicit
approval. Do not discard or overwrite the user's uncommitted changes.

## 13. Reporting

Before a non-trivial change, report: current understanding, problem,
proposed change, affected files, alternatives.

After a change, report: changed files, what changed, validation results,
remaining issues, and further improvements (proposed separately, not
implemented).
