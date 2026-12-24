import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const SHA = '0123456789abcdef0123456789abcdef01234567';

function runBuild(root, commit) {
  const env = { ...process.env };
  delete env.COMMIT_SHA;
  if (commit !== undefined) {
    env.COMMIT_SHA = commit;
  }
  return spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      out.push(...listFiles(path, base));
    } else {
      out.push(path.slice(base.length + 1));
    }
  }
  return out.sort();
}

function snapshot(dir) {
  return Object.fromEntries(
    listFiles(dir).map((rel) => [rel, readFileSync(join(dir, rel), 'utf8')]),
  );
}

test('build creates the site and version.json for the given commit', () => {
  const result = runBuild(ROOT, SHA);
  assert.equal(result.status, 0, result.stderr);
  for (const file of ['index.html', 'style.css', 'app.js', 'version.json']) {
    assert.ok(existsSync(join(DIST, file)), `missing dist/${file}`);
  }
  const version = JSON.parse(readFileSync(join(DIST, 'version.json'), 'utf8'));
  assert.equal(version.commit, SHA);
  assert.equal(version.node, process.version);
});

test('no placeholder is left in the built output', () => {
  const result = runBuild(ROOT, SHA);
  assert.equal(result.status, 0, result.stderr);
  for (const rel of listFiles(DIST)) {
    const content = readFileSync(join(DIST, rel), 'utf8');
    assert.doesNotMatch(content, /__[A-Z][A-Z_]*__/, `placeholder left in ${rel}`);
  }
});

test('two builds of the same commit are identical', () => {
  assert.equal(runBuild(ROOT, SHA).status, 0);
  const first = snapshot(DIST);
  assert.equal(runBuild(ROOT, SHA).status, 0);
  const second = snapshot(DIST);
  assert.deepEqual(second, first);
});

test('build fails without a commit when there is no git repository', () => {
  const parent = mkdtempSync(join(tmpdir(), 'build-test-'));
  const copy = join(parent, 'app');
  try {
    cpSync(join(ROOT, 'scripts'), join(copy, 'scripts'), { recursive: true });
    cpSync(join(ROOT, 'src'), join(copy, 'src'), { recursive: true });
    const env = { ...process.env, GIT_CEILING_DIRECTORIES: parent };
    delete env.COMMIT_SHA;
    const result = spawnSync(process.execPath, [join(copy, 'scripts', 'build.mjs')], {
      cwd: copy,
      env,
      encoding: 'utf8',
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /COMMIT_SHA/);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('build rejects a value that is not a full commit SHA', () => {
  const result = runBuild(ROOT, 'not-a-sha');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not a full lowercase hexadecimal SHA/);
});
