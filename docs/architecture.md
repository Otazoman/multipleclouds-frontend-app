# Architecture

[日本語](architecture.ja.md)

## Overview

```
 Browser ── https://<site>/ ── CDN / static hosting of each cloud
    │                          (AWS S3 + CloudFront, Google Cloud Storage, Azure Blob $web)
    │
    └── /api/* ── (entry point set up by the infrastructure repository) ── backend API of the same cloud
```

- The site is a single-page React app built by Vite. The build output is a
  folder of static files (`dist/`). The screens (login, book list, create and
  edit) are described in [screens.md](screens.md).
- The pipelines of the three clouds build the same commit and upload `dist/`
  to the cloud's static hosting.
- The page calls the API only through `/api` on its own origin. The entry
  point that forwards `/api` is part of the infrastructure
  (`cdktn_multicloud_webinfra`); this repository does not configure it.
- The API the screens use is described in
  [docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md)
  of the backend repository. This document does not repeat it.

## Pages and files

| File | Role |
| --- | --- |
| `index.html` | The page shell: the mount point `#root` and the `<noscript>` text |
| `src/main.tsx` | Starts React in `StrictMode` and imports the CSS |
| `src/App.tsx` | The app shell: the session (`/api/auth/me`), hash routing, the header, the notices, and the screen that is shown. The screens stay mounted (hidden) when the session ends |
| `src/app-context.ts` | The values the screens share: the user, the memory of books, the list cache, and the functions to navigate, to show a notice, and to end the session |
| `src/screens/LoginScreen.tsx` | Login and the messages of failed logins |
| `src/screens/BookListScreen.tsx` | Search, filter, paging, delete |
| `src/screens/BookFormScreen.tsx` | Create and edit, lending, return, extension, saving with idempotency keys |
| `src/components/Footer.tsx` | Commit, Node.js, cloud and API version (shows 確認中 while loading, 不明 when a value cannot be read) |
| `src/components/ConfirmDialog.tsx`, `src/components/Link.tsx` | Native `<dialog>` for confirmations; in-app links that ask before leaving unsaved changes |
| `src/api/client.ts` | `fetch` calls, the error shape (`ApiError`), the GraphQL call |
| `src/api/shapes.ts` | Checks the shape of every answer before it is used |
| `src/api/auth.ts`, `src/api/books.ts` | The auth calls, `/api/healthz`, and the book operations (GraphQL documents) |
| `src/lib/` | Dates (real dates, the local today, overdue), search (`ilike` escaping, the `where` argument), validation, the book memory (newest version), routes, idempotency keys, the list cache |
| `src/build-info.ts` | Reads `version.json` with `fetch` (`cache: 'no-store'`) and checks its shape |
| `src/site.css` | Styles, light and dark colors (`prefers-color-scheme`) |
| `plugins/version-json.ts` | Vite plugin. Build: writes `version.json`. Dev: serves it |
| `vite.config.ts` | Dev server (port 5173, `/api` proxy), build options, Vitest settings |

## Build output

`npm run build` runs the type check and `vite build`, and writes:

| File | Content |
| --- | --- |
| `dist/index.html` | The page. Refers only to files in `assets/`, with absolute paths |
| `dist/assets/index-<hash>.js` | The application (React and the page) |
| `dist/assets/index-<hash>.css` | The styles |
| `dist/version.json` | `{"commit": "<full SHA>", "node": "v22.24.0"}`, two spaces and a final newline |

- The commit comes from the environment variable `COMMIT_SHA`. If it is not
  set, the build uses `git rev-parse HEAD`. The value must be a full, lowercase
  hexadecimal SHA (40 or 64 characters), or the build fails.
- The commit is not in the JavaScript or the CSS. The page reads it from
  `version.json` at run time. A new commit therefore changes only
  `version.json` and, when the code changes, the hashed files.
- The output has no build time, no cloud name and no source maps. The same
  commit gives byte-identical output.

## Security rules for the output

The entry of each cloud sends this Content-Security-Policy (set in
`app/src/config/frontend/securityheaders.ts` of `cdktn_multicloud_webinfra`):

```
default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'
```

The build is set up for it:

- no inline `<script>` or `<style>`, no `style=` or event handler attributes
- no `data:` URIs (`build.assetsInlineLimit` is `0`)
- no `eval` and no external URL in the page or the CSS
- no source maps in `dist/`

In the code: no `dangerouslySetInnerHTML`. Text from outside is shown as text.
`VITE_` variables are published in the bundle, so they hold only public values.

The tests in `__tests__/build.test.ts` check these rules on the built output.
The header itself is set where the site is served (the infrastructure
repository), and the tests do not check it.

## Relation to the backend

| Topic | Decision |
| --- | --- |
| Calls | `fetch` to `/api/...`. No GraphQL client (the API is GraphQL over `POST /api/graphql`, see the backend's `docs/books-app.md`) |
| Login | Session cookie set by the API (`__Host-session`, `HttpOnly`, `Secure`). The page does not read it |
| Routing | The URL hash (`#/books`, `#/books/new`, `#/books/<id>`), no router library. Unknown hashes show the list. The static hosts are assumed not to fall back to `index.html`, so the path stays `/` (an assumption; check it on each host) |
| Storage | Nothing in `localStorage` or `sessionStorage`. The books and the session are kept in memory only |
| Versions | The footer shows the version of this build and, from `/api/healthz`, the cloud and the API version |
| GraphQL field order | In a selection, `id` must not be the first field. `BOOK_FIELDS` in `src/api/books.ts` starts with `title`. The Azure WAF blocks a body that starts a selection with `{ id <word>` (answered with a 403), which breaks every book screen |
| Errors | Each error code the screens handle has one defined action (see [screens.md](screens.md)). Other codes show a general message |
