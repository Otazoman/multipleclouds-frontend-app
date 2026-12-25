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
  folder of static files (`dist/`).
- The pipelines of the three clouds build the same commit and upload `dist/`
  to the cloud's static hosting.
- The page calls the API only through `/api` on its own origin. The entry
  point that forwards `/api` is part of the infrastructure
  (`cdktn_multicloud_webinfra`); this repository does not configure it.
- **The book screens do not exist yet.** The page shows the build information
  only. The planned screens and the API they use are described in
  [docs/books-app.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/books-app.md)
  of the backend repository.

## Pages and files

| File | Role |
| --- | --- |
| `index.html` | The page shell: the mount point `#root` and the `<noscript>` text |
| `src/main.tsx` | Starts React in `StrictMode` and imports the CSS |
| `src/App.tsx` | The page. Shows the commit (short and full) and the Node.js version, or a short message when `version.json` cannot be loaded |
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
  hexadecimal SHA, or the build fails.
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
| Routing | Planned: the URL hash (`#/books`), no router library. The static hosts are assumed not to fall back to `index.html`, so the path stays `/` (an assumption; check it on each host) |
| Versions | The page shows the version of this build. The API version is shown by the API (`/api/healthz`), when the screens exist |

## Planned screens (not built yet)

The planned screens are a login, a list of books, and a form to create and
edit books. They are not part of this repository yet. When they are added,
this document and `docs/getting-started.md` are updated with them.
