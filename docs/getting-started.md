# Getting started

[日本語](getting-started.ja.md)

Local work: install, checks, the development server and the local backend.
For delivery and the pipelines, see [operations.md](operations.md).

## Prerequisites

- Node.js 22.24.0 (the version in `.nvmrc`). With nvm: `nvm install` in this folder.
- npm (included with Node.js).
- git. Needed when the build or the dev server has no `COMMIT_SHA`; they then read `git rev-parse HEAD`.
- For the local backend only: Docker, the backend repository (`multipleclouds-api-app`), and Node.js 24 (to create a user).

## Run the site locally

**When**: you want to see and change the site in a browser.

### Basic commands

1. In this folder, install the exact dependencies. Where: host.
   ```sh
   npm ci
   ```
   Success: the command ends without an error.
2. Start the development server. Where: host.
   ```sh
   npm run dev
   ```
   Success: the terminal shows `http://localhost:5173/`.
3. Open http://localhost:5173 in a browser. Success: the login screen (or the book list when already logged in). Logging in needs the backend: see [Log in with the local backend](#log-in-with-the-local-backend).

### If an error occurs

| Message | Cause | Fix |
| --- | --- | --- |
| The server does not start (port 5173 in use) | Another process uses port 5173. The port is fixed | Stop the other process, then run `npm run dev` again |
| The footer shows 不明, and `/version.json` answers with `build: ERROR: COMMIT_SHA is not set and ...` | The folder is not a git repository and `COMMIT_SHA` is not set | Run `COMMIT_SHA=<full commit SHA> npm run dev` |
| Requests to `/api` fail, or the book list does not load | The local backend is not running, or it is on another port | Start the backend ([Log in with the local backend](#log-in-with-the-local-backend)), or set `API_PROXY_TARGET` (see Notes) |

### Notes

- `/api` is forwarded to `http://localhost:8081` (the AWS API of the backend's `compose.yaml`), with the path unchanged. To use another API:
  ```sh
  API_PROXY_TARGET=http://localhost:8082 npm run dev
  ```
  `API_PROXY_TARGET` is read only in `vite.config.ts`.
- The dev server also serves `version.json`, so the footer shows the commit of the working copy.

## Check a change

**When**: after each change, before you push it.

### Basic commands

1. Type check. Where: host.
   ```sh
   npm run typecheck
   ```
   Success: no errors.
2. Run the tests. Where: host.
   ```sh
   npm test
   ```
   Success: all tests pass. The tests build into temporary folders and do not change `dist/`.
3. Build with the commit of your working copy. Where: host.
   ```sh
   COMMIT_SHA=$(git rev-parse HEAD) npm run build
   ```
   Success: `dist/index.html`, `dist/assets/` and `dist/version.json` exist. `cat dist/version.json` shows your commit.

### If an error occurs

| Message | Cause | Fix |
| --- | --- | --- |
| `build: ERROR: COMMIT_SHA is not set and \`git rev-parse HEAD\` failed.` | No `COMMIT_SHA`, and no commit to read | Set `COMMIT_SHA` to a full commit SHA, or run inside a git repository with a commit |
| `build: ERROR: commit "..." is not a full lowercase hexadecimal SHA.` | `COMMIT_SHA` is not a full lowercase SHA | Use `$(git rev-parse HEAD)` as in step 3 |
| Type errors or failing tests | The change breaks code or behavior | Fix the code. Add tests for the changed behavior. Do not change the tests to make them pass |

### Notes

- `npm ci` installs the exact versions in `package-lock.json`. Use it instead of `npm install`.
- `npm run build` runs the type check first, then Vite.

## Log in with the local backend

**When**: you want to use the book list and the forms on your computer.

### Basic commands

1. Start the three-node backend with login turned on. Where: the backend repository.
   ```sh
   LOCAL_SESSION_SECRET=$(openssl rand -hex 32) LOCAL_ALLOWED_ORIGIN=http://localhost:5173 docker compose up -d --build
   ```
   Then set up the databases as described in the backend's [local-development.md](https://github.com/Otazoman/multipleclouds-api-app/blob/dev/docs/local-development.md). Success: `curl localhost:8081/readyz` returns `"status":"ok"`.
2. Create a user. Where: the backend repository. Type a throwaway password of at least 12 characters when `read` asks for it (it is not shown). Success: the user is added and the command ends without an error.
   ```sh
   npm ci
   read -rs LOCAL_PASSWORD
   printf '%s\n' "$LOCAL_PASSWORD" | npm run -s hash-password | docker compose run --rm -T tools scripts/user-set.sh add user@example.com "Example User"
   unset LOCAL_PASSWORD
   ```
3. Start the site (see [Run the site locally](#run-the-site-locally)) and log in at http://localhost:5173 with `user@example.com` and the password from step 2. Success: the book list opens.

### If an error occurs

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| `403` on login, or the login does not work | The backend must allow the origin `http://localhost:5173` (`LOCAL_ALLOWED_ORIGIN`). The API answers `403` to a `POST` from another origin | Start the backend with `LOCAL_ALLOWED_ORIGIN=http://localhost:5173`, using the command in step 1 |
| Login fails and no session cookie is kept | The site is opened as `127.0.0.1`. The cookie is `Secure` and is accepted on `localhost` | Open http://localhost:5173 |
| `メールアドレスかパスワードが正しくありません。` | Wrong email or password, or the user was not created | Check step 2. Create the user again with another password if needed |
| `ログインの失敗が続いたため、一時的に止めています。約 N 分待ってから、もう一度お試しください。` | Too many failed logins | Wait the number of minutes shown |
| `curl localhost:8081/readyz` does not return `"status":"ok"` | The database setup in step 1 is not finished | Finish the steps in the backend document |

### Notes

- Login is on only when `SESSION_SECRET` (at least 32 bytes) is set. The backend passes it on as `LOCAL_SESSION_SECRET` (step 1).
- The backend's `docs/books-app.md` describes the login and the API. This repository does not repeat it.
- Never type the password into a command line. Step 2 reads it from the keyboard.

## Stop the local backend

**When**: you have finished, or you want to free the containers.

### Basic commands

1. In the backend repository, stop the containers. Where: the backend repository. Success: `docker compose ps` lists no running services.
   ```sh
   docker compose down
   ```
2. To delete the local databases too, add `-v`. Where: the backend repository. Success: the databases are gone and must be created again (see [Log in with the local backend](#log-in-with-the-local-backend)).
   ```sh
   docker compose down -v
   ```

### Notes

- `-v` deletes the data of the local databases. Only use it when you do not need the data.
