import { describe, expect, it } from 'vitest';
import { resolveCommit, versionJson } from '../plugins/version-json.ts';

const SHA = '0123456789abcdef0123456789abcdef01234567';
const noGit = (): string => {
  throw new Error('not a git repository');
};

describe('resolveCommit', () => {
  it('uses COMMIT_SHA when it is set', () => {
    expect(resolveCommit({ COMMIT_SHA: SHA }, noGit)).toBe(SHA);
  });

  it('falls back to git when COMMIT_SHA is empty', () => {
    expect(resolveCommit({ COMMIT_SHA: '' }, () => `${SHA}\n`)).toBe(SHA);
  });

  it('fails with a clear message when neither COMMIT_SHA nor git gives a commit', () => {
    expect(() => resolveCommit({}, noGit)).toThrow(/COMMIT_SHA is not set/);
  });

  it('rejects a value that is not a full lowercase SHA', () => {
    expect(() => resolveCommit({ COMMIT_SHA: 'not-a-sha' }, noGit)).toThrow(
      /not a full lowercase hexadecimal SHA/,
    );
    expect(() => resolveCommit({ COMMIT_SHA: SHA.toUpperCase() }, noGit)).toThrow(
      /not a full lowercase hexadecimal SHA/,
    );
    expect(() => resolveCommit({ COMMIT_SHA: SHA.slice(0, 39) }, noGit)).toThrow(
      /not a full lowercase hexadecimal SHA/,
    );
  });
});

describe('versionJson', () => {
  it('writes commit and node with two spaces and a final newline', () => {
    const text = versionJson({ COMMIT_SHA: SHA });
    expect(text).toBe(`{\n  "commit": "${SHA}",\n  "node": "${process.version}"\n}\n`);
  });
});
