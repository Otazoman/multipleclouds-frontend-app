// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { FakeApi, installFakeApi, SHA } from './support/fake-api';

let api: FakeApi;

beforeEach(() => {
  location.hash = '';
  api = installFakeApi(new FakeApi());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the login screen when the session check says not logged in', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeTruthy();
    expect(api.callsFor('/auth/me')).toHaveLength(1);
  });

  it('shows the book list after the session check succeeds', async () => {
    api.loggedIn = true;
    render(<App />);
    expect(await screen.findByRole('heading', { name: '書籍の一覧' })).toBeTruthy();
  });

  it('shows the commit, the Node.js version, the cloud and the API version in the footer', async () => {
    render(<App />);
    expect(await screen.findByText(SHA)).toBeTruthy();
    expect(screen.getByText('v22.24.0')).toBeTruthy();
    expect(await screen.findByText('aws')).toBeTruthy();
    expect(screen.getByText('1.2.3')).toBeTruthy();
    expect(screen.getByText(SHA.slice(0, 7))).toBeTruthy();
    expect(api.callsFor('/version.json')).toHaveLength(1);
    expect(api.callsFor('/healthz')).toHaveLength(1);
  });

  it('shows 不明 in the footer when healthz and version.json fail, and still shows the login', async () => {
    const original = api.fetch.getMockImplementation();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/healthz') || url.endsWith('/version.json')) {
          return new Response('no', { status: 500 });
        }
        return original!(input, init);
      }),
    );
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeTruthy();
    expect(await screen.findAllByText('不明')).toHaveLength(5);
  });
});
