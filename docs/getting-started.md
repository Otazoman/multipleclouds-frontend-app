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
  (`multipleclouds-api-app`), and Node.js 24 for creating a user (the backend's `engines` field).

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
- `version.json` is served by the dev server too, so the footer shows the
  commit of the working copy (`COMMIT_SHA` or `git rev-parse HEAD`).
- `/api` is forwarded to `http://localhost:8081` without changing the path. That
  is the AWS API of the backend's `compose.yaml`. To forward to another API:

  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```

  `API_PROXY_TARGET` is read only in `vite.config.ts`.

## 4. Local backend and a first login

The screens log in through the API. Locally, the backend runs in Docker with
three nodes. The steps below were checked with the backend's `compose.yaml`
and the commands of its README.

- `SESSION_SECRET` (at least 32 bytes) turns on login. Without it the API does
  not check sessions. The backend's `compose.yaml` passes it on as
  `LOCAL_SESSION_SECRET`.
- `ALLOWED_ORIGIN` must be exactly the origin of this site, `http://localhost:5173`.
  The API answers `403` to every `POST` with another `Origin`. The compose file
  passes it on as `LOCAL_ALLOWED_ORIGIN`. The Vite proxy does not change the
  `Origin` header.
- The session cookie is `__Host-session` with `Secure`. Use `localhost`, not
  `127.0.0.1`: the browser accepts the `Secure` cookie on `http://localhost`.
  (Checked with Chromium: the cookie arrives over `http://localhost`.)

### 4.1 Start the backend

In the backend repository (`multipleclouds-api-app`), with Docker:

```sh
LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d --build
```

Set up the databases, in the order of the backend README ("Local testing (three nodes)"):

```sh
docker compose run --rm tools scripts/database-create.sh
docker compose run --rm tools scripts/migrate.sh
docker compose run --rm tools scripts/api-role-setup.sh
docker compose run --rm tools scripts/replication-setup.sh
docker compose run --rm tools scripts/switchover.sh aws
docker compose run --rm tools scripts/replication-status.sh
```

Check that the AWS API answers: `curl localhost:8081/readyz` returns `"status":"ok"`.

### 4.2 Create a user

Creating a user needs the packages of the backend once (`npm ci` in the backend
repository, with Node.js 24 as its `engines` field asks). The password is read
from standard input and is not shown. Use a throwaway password of at least 12
characters:

```sh
npm ci
printf '%s\n' 'local-example-password' | npm run -s hash-password | docker compose run --rm -T tools scripts/user-set.sh add user@example.com "Example User"
```

### 4.3 Start the site and log in

In this repository:

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Log in with `user@example.com` and the password you
chose. The book list opens. The screens are described in [screens.md](screens.md).

The backend's `docs/books-app.md` describes the login and the API. This
repository does not repeat it.

To stop the backend, run `docker compose down` in its repository. Add `-v` to
delete its databases too.

## 5. Test changes

Run `npm run typecheck` and `npm test` after each change. Add tests for changed
behavior. Do not change the tests to make them pass.
