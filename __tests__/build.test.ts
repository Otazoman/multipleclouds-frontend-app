import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = join(ROOT, 'vite.config.ts');
const SHA = '0123456789abcdef0123456789abcdef01234567';
const OTHER_SHA = 'fedcba9876543210fedcba9876543210fedcba98';

const tempDirs: string[] = [];
const savedCommit = process.env.COMMIT_SHA;

const newDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-build-test-'));
  tempDirs.push(dir);
  return dir;
};

/** Builds the site into a new folder with the given COMMIT_SHA. */
const buildSite = async (commit: string): Promise<string> => {
  process.env.COMMIT_SHA = commit;
  const outDir = join(newDir(), 'dist');
  await build({
    configFile: CONFIG,
    logLevel: 'silent',
    build: { outDir, emptyOutDir: true },
  });
  return outDir;
};

const listFiles = (dir: string, base = dir): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path, base) : [path.slice(base.length + 1)];
  });

const readText = (dir: string, rel: string): string => readFileSync(join(dir, rel), 'utf8');

let site: string;

beforeAll(async () => {
  site = await buildSite(SHA);
});

afterAll(() => {
  if (savedCommit === undefined) {
    delete process.env.COMMIT_SHA;
  } else {
    process.env.COMMIT_SHA = savedCommit;
  }
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('build output', () => {
  it('creates index.html, hashed assets and version.json for the given commit', () => {
    expect(existsSync(join(site, 'index.html'))).toBe(true);
    expect(listFiles(join(site, 'assets')).some((f) => /^index-.*\.js$/.test(f))).toBe(true);
    expect(listFiles(join(site, 'assets')).some((f) => /^index-.*\.css$/.test(f))).toBe(true);
    const version = JSON.parse(readText(site, 'version.json'));
    expect(version).toEqual({ commit: SHA, node: process.version });
  });

  it('writes version.json exactly: two spaces and a final newline', () => {
    expect(readText(site, 'version.json')).toBe(
      `{\n  "commit": "${SHA}",\n  "node": "${process.version}"\n}\n`,
    );
  });

  it('keeps the commit out of the bundle (the page reads version.json)', () => {
    for (const rel of listFiles(site).filter((f) => f !== 'version.json')) {
      expect(readText(site, rel), rel).not.toContain(SHA);
    }
  });

  it('two builds of the same commit are identical', async () => {
    const snapshot = (dir: string): Record<string, string> =>
      Object.fromEntries(
        listFiles(dir).map((rel) => [rel, readFileSync(join(dir, rel)).toString('base64')]),
      );
    const second = await buildSite(SHA);
    expect(snapshot(second)).toEqual(snapshot(site));
  });

  it('a different commit changes only version.json', async () => {
    const other = await buildSite(OTHER_SHA);
    const changed = listFiles(other).filter(
      (rel) => readText(other, rel) !== readText(site, rel),
    );
    expect(changed).toEqual(['version.json']);
  });

  it('fails when COMMIT_SHA is not a full lowercase SHA', async () => {
    await expect(buildSite('not-a-sha')).rejects.toThrow(/not a full lowercase hexadecimal SHA/);
  });
});

describe('Content-Security-Policy rules for the output', () => {
  it('index.html has no inline script or style, no event handler attributes, no style attributes', () => {
    const html = readText(site, 'index.html');
    expect(html).not.toMatch(/<style\b/i);
    for (const [, body] of html.matchAll(/<script\b[^>]*>([^<]*)<\/script>/gi)) {
      expect(body).toBe('');
    }
    expect(html.match(/<script\b[^>]*>/gi)?.every((tag) => /\ssrc="\/assets\//.test(tag))).toBe(true);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/\sstyle\s*=/i);
  });

  it('every file index.html refers to exists in the output', () => {
    const html = readText(site, 'index.html');
    const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref.startsWith('/'), ref).toBe(true);
      expect(existsSync(join(site, ref)), ref).toBe(true);
    }
  });

  it('has no external URL and no data: URI in index.html or the CSS', () => {
    const css = listFiles(site).filter((f) => f.endsWith('.css'));
    for (const rel of ['index.html', ...css]) {
      const text = readText(site, rel);
      expect(text, rel).not.toMatch(/https?:\/\//);
      expect(text, rel).not.toMatch(/data:/);
      expect(text, rel).not.toMatch(/url\(/);
    }
  });

  it('the JavaScript uses no eval, no Function constructor and no data: URI', () => {
    const js = listFiles(site).filter((f) => f.endsWith('.js'));
    expect(js.length).toBeGreaterThan(0);
    for (const rel of js) {
      const text = readText(site, rel);
      expect(text, rel).not.toMatch(/\beval\(/);
      expect(text, rel).not.toMatch(/new Function\(/);
      expect(text, rel).not.toMatch(/["'`(]data:/);
    }
  });

  it('has no source maps', () => {
    expect(listFiles(site).filter((f) => f.endsWith('.map'))).toEqual([]);
    for (const rel of listFiles(site).filter((f) => f.endsWith('.js'))) {
      expect(readText(site, rel), rel).not.toMatch(/sourceMappingURL/);
    }
  });
});
