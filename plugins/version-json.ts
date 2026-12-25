import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

/** Served at the site root; read by the page at run time (src/build-info.ts). */
export const VERSION_FILE = 'version.json';

const COMMIT_PATTERN = /^[0-9a-f]{40,64}$/;
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const fail = (message: string): never => {
  throw new Error(`build: ERROR: ${message}`);
};

/**
 * The commit comes from COMMIT_SHA, falling back to `git rev-parse HEAD`.
 * `readGitHead` is passed in so that the fallback can be tested.
 */
export const resolveCommit = (env: NodeJS.ProcessEnv, readGitHead: () => string): string => {
  let sha = (env.COMMIT_SHA ?? '').trim();
  if (sha === '') {
    try {
      sha = readGitHead().trim();
    } catch {
      fail(
        'COMMIT_SHA is not set and `git rev-parse HEAD` failed. Set COMMIT_SHA to the commit to build, or run inside a git repository that has at least one commit.',
      );
    }
  }
  if (!COMMIT_PATTERN.test(sha)) {
    fail(`commit "${sha}" is not a full lowercase hexadecimal SHA.`);
  }
  return sha;
};

const readGitHead = (): string =>
  execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** The file content: the same commit and Node.js version give the same bytes. */
export const versionJson = (env: NodeJS.ProcessEnv = process.env): string => {
  const commit = resolveCommit(env, readGitHead);
  return JSON.stringify({ commit, node: process.version }, null, 2) + '\n';
};

/** Serves the same file in `vite dev` (computed per request). */
const devPlugin: Plugin = {
  name: 'version-json:dev',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next) => {
      if (req.url?.split('?')[0] !== `/${VERSION_FILE}`) {
        next();
        return;
      }
      try {
        res.setHeader('content-type', 'application/json');
        res.end(versionJson());
      } catch (error) {
        res.statusCode = 500;
        res.end((error as Error).message);
      }
    });
  },
};

/**
 * Writes version.json into the build output. The commit is checked in
 * buildStart, so a missing or invalid commit fails the build before anything
 * is written. Only `vite build` uses it: dev and test runs need no commit.
 */
export const versionJsonPlugins = (): Plugin[] => {
  let content = '';
  const buildPlugin: Plugin = {
    name: 'version-json:build',
    apply: 'build',
    buildStart() {
      content = versionJson();
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: VERSION_FILE, source: content });
    },
  };
  return [buildPlugin, devPlugin];
};
