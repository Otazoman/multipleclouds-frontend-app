// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const SHA = '0123456789abcdef0123456789abcdef01234567';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the commit and the Node.js version from version.json', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ commit: SHA, node: 'v22.24.0' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText(SHA.slice(0, 7))).toBeTruthy();
    expect(screen.getByText(SHA)).toBeTruthy();
    expect(screen.getByText('v22.24.0')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/version.json', expect.objectContaining({ cache: 'no-store' }));
  });

  it('shows a short message when version.json cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('missing', { status: 404 })));

    render(<App />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('ビルド情報を読み込めませんでした。');
    expect(screen.getAllByText('-')).toHaveLength(3);
  });
});
