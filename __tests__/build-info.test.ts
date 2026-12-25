import { describe, expect, it } from 'vitest';
import { parseBuildInfo } from '../src/build-info';

const SHA = '0123456789abcdef0123456789abcdef01234567';

describe('parseBuildInfo', () => {
  it('accepts the content of version.json', () => {
    expect(parseBuildInfo({ commit: SHA, node: 'v22.24.0' })).toEqual({ commit: SHA, node: 'v22.24.0' });
  });

  it('rejects values that are not an object', () => {
    expect(() => parseBuildInfo(null)).toThrow(/not an object/);
    expect(() => parseBuildInfo('text')).toThrow(/not an object/);
  });

  it('rejects a commit that is not a full lowercase SHA', () => {
    expect(() => parseBuildInfo({ commit: 'abc1234', node: 'v22.24.0' })).toThrow(/valid commit/);
    expect(() => parseBuildInfo({ commit: 42, node: 'v22.24.0' })).toThrow(/valid commit/);
  });

  it('rejects a Node.js version in another form', () => {
    expect(() => parseBuildInfo({ commit: SHA, node: '22.24.0' })).toThrow(/valid node version/);
    expect(() => parseBuildInfo({ commit: SHA })).toThrow(/valid node version/);
  });
});
