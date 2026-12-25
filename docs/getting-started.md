# Getting started

[日本語](getting-started.ja.md)

This guide covers the local work: install, checks, the development server and
the local backend. For the pipelines and the clouds, see
[operations.md](operations.md).

## 1. Prerequisites

- Node.js 22.24.0 (the version in `.nvmrc`). With nvm: `nvm install` in this folder.
- npm (included with Node.js).
- git, if you build without `COMMIT_SHA` (the build then reads `git rev-parse HEAD`).
- For the local backend (section 4): Docker and the backend repository
  (`multipleclouds-api-app`).

## 2. Install and check

```sh
npm ci
npm run typecheck
npm test
COMMIT_SHA=$(git rev-parse HEAD) npm run build
```

- `npm ci` installs the exact versions in `package-lock.json`. Use it instead of `npm install`.
- `npm test` builds the site into temporary folders and checks the output (see
  [architecture.md](architecture.md)). It does not change `dist/`.
- `npm run build` writes `dist/`: `index.html`, `assets/`, `version.json`.
- Without `COMMIT_SHA`, the build uses `git rev-parse HEAD`. If the folder is
  not a git repository, set `COMMIT_SHA` to a full commit SHA.

## 3. Development server

```sh
npm run dev
```

- Open http://localhost:5173 (the port is fixed; the server stops if it is in use).
- `version.json` is served by the dev server too, so the page shows the
  commit of the working copy (`COMMIT_SHA` or `git rev-parse HEAD`).
- `/api` is forwarded to `http://localhost:8081` without changing the path. That
  is the AWS API of the backend's `compose.yaml`. To forward to another API:

  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```

  `API_PROXY_TARGET` is read only in `vite.config.ts`.
- The page does not call `/api` yet, so the proxy is set up for the book
  screens, which come later.

## 4. Local backend with login

The book screens will log in through the API. Locally, that needs the backend
running with a session key and an allowed Origin. Checked against the backend's
code (`src/config.ts`, `src/server.ts`, `src/auth/session.ts`) and its README:

- `SESSION_SECRET` (at least 32 bytes) turns on login. Without it the API does
  not check sessions. The backend's `compose.yaml` passes it on as
  `LOCAL_SESSION_SECRET`.
- `ALLOWED_ORIGIN` must be exactly the origin of this site, `http://localhost:5173`.
  The API answers `403` to every `POST` with another `Origin`. The Vite proxy
  does not change the `Origin` header (`changeOrigin` is off), so the browser's
  origin reaches the API unchanged. The compose file passes it on as
  `LOCAL_ALLOWED_ORIGIN`.
- The session cookie is `__Host-session` with `Secure`. Browsers accept
  `Secure` cookies on `http://localhost`, so use `localhost` and not
  `127.0.0.1` or another host name. Whether every browser accepts this is not
  checked yet; it will be checked with the book screens.
- The API serves the `/api` prefix itself, so the proxy must not remove it.
  The backend strips `/api` from the path, which matches this proxy.

Steps (in the backend repository, follow its README section on local testing
with three nodes):

```sh
# In multicloud_api_apps: start the nodes with login and this site's origin
LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d

# Create a user (the backend README shows the full command)
```

Then, in this repository, run `npm run dev` and open http://localhost:5173.

The backend's `docs/books-app.md` describes the login and the API. This
repository does not repeat it.

## 5. Test changes

Run `npm run typecheck` and `npm test` after each change. Add tests for changed
behavior. Do not change the tests to make them pass.
