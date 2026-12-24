// Plain Node.js build: copies src/ to dist/, replaces placeholders and writes dist/version.json.
// The commit comes from COMMIT_SHA, falling back to `git rev-parse HEAD`.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const TEXT_EXTENSIONS = new Set(['.html', '.css', '.js']);

function fail(message) {
  console.error(`build: ERROR: ${message}`);
  process.exit(1);
}

function resolveCommit() {
  let sha = (process.env.COMMIT_SHA ?? '').trim();
  if (sha === '') {
    try {
      sha = execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch {
      fail('COMMIT_SHA is not set and `git rev-parse HEAD` failed. Set COMMIT_SHA to the commit to build, or run inside a git repository that has at least one commit.');
    }
  }
  if (!/^[0-9a-f]{40,64}$/.test(sha)) {
    fail(`commit "${sha}" is not a full lowercase hexadecimal SHA.`);
  }
  return sha;
}

function listFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(path));
    } else {
      files.push(path);
    }
  }
  return files;
}

const commit = resolveCommit();
const nodeVersion = process.version;

if (!existsSync(SRC)) {
  fail(`source folder not found: ${SRC}`);
}

rmSync(DIST, { recursive: true, force: true });
cpSync(SRC, DIST, { recursive: true });

const replacements = [
  ['__COMMIT_SHA__', commit],
  ['__NODE_VERSION__', nodeVersion],
];

for (const file of listFiles(DIST)) {
  if (!TEXT_EXTENSIONS.has(extname(file))) {
    continue;
  }
  let content = readFileSync(file, 'utf8');
  for (const [placeholder, value] of replacements) {
    content = content.replaceAll(placeholder, value);
  }
  const leftover = content.match(/__[A-Z][A-Z_]*__/);
  if (leftover) {
    fail(`unreplaced placeholder ${leftover[0]} in ${file}`);
  }
  writeFileSync(file, content);
}

writeFileSync(join(DIST, 'version.json'), JSON.stringify({ commit, node: nodeVersion }, null, 2) + '\n');

console.log(`build: ok (commit ${commit}, node ${nodeVersion}) -> ${DIST}`);
