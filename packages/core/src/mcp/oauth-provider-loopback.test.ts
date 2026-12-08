/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockOpenBrowserSecurely = vi.hoisted(() => vi.fn());
vi.mock('../utils/secure-browser-launcher.js', () => ({
  openBrowserSecurely: mockOpenBrowserSecurely,
}));

import { MCPOAuthProvider } from './oauth-provider.js';
import type { MCPOAuthConfig } from './oauth-provider.js';
import type { MCPOAuthTokenStorage } from './oauth-token-storage.js';
import type { OAuthCredentials } from './token-storage/types.js';

const ISSUER = 'https://auth.example.com';
const REGISTER_URL = `${ISSUER}/register`;
const TOKEN_URL = `${ISSUER}/token`;

function oauthConfig(): MCPOAuthConfig {
  return {
    enabled: true,
    authorizationUrl: `${ISSUER}/authorize`,
    tokenUrl: TOKEN_URL,
    registrationUrl: REGISTER_URL,
    scopes: [],
  };
}

function memoryStorage(initial?: OAuthCredentials) {
  const saved: OAuthCredentials[] = [];
  let current = initial ?? null;
  const storage = {
    getCredentials: vi.fn(async () => current),
    setCredentials: vi.fn(async (credentials: OAuthCredentials) => {
      current = credentials;
    }),
    saveToken: vi.fn(
      async (
        serverName: string,
        token: OAuthCredentials['token'],
        clientId?: string,
        tokenUrl?: string,
        mcpServerUrl?: string,
        redirectUri?: string,
      ) => {
        current = {
          serverName,
          token,
          clientId,
          tokenUrl,
          mcpServerUrl,
          redirectUri,
          updatedAt: Date.now(),
        };
        saved.push(current);
      },
    ),
  };
  return {
    storage: storage as unknown as MCPOAuthTokenStorage,
    saved,
    current: () => current,
  };
}

function storedClient(port: number, clientId: string): OAuthCredentials {
  return {
    serverName: 'o1-lists',
    token: { accessToken: 'old', tokenType: 'Bearer' },
    clientId,
    tokenUrl: TOKEN_URL,
    redirectUri: `http://127.0.0.1:${port}/oauth/callback`,
    updatedAt: 0,
  };
}

/** GET a URL with a fresh connection; resolves with the status code. */
function hit(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent: false }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      })
      .on('error', reject);
  });
}

async function freePort(): Promise<number> {
  const server = http.createServer();
  await new Promise<void>((resolve) =>
    server.listen({ port: 0, host: '127.0.0.1' }, resolve),
  );
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('MCPOAuthProvider loopback redirect', () => {
  let registrations: string[];
  let refuseIpRedirect: boolean;
  let lastRedirectUri: string | undefined;
  let lastCallbackPort: number | undefined;
  let blocker: http.Server | undefined;

  beforeEach(() => {
    registrations = [];
    refuseIpRedirect = false;
    lastRedirectUri = undefined;
    lastCallbackPort = undefined;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === REGISTER_URL) {
          const body = JSON.parse(String(init?.body)) as {
            redirect_uris: string[];
          };
          const redirectUri = body.redirect_uris[0];
          if (refuseIpRedirect && redirectUri.includes('127.0.0.1')) {
            return json({ error: 'invalid_redirect_uri' }, 400);
          }
          registrations.push(redirectUri);
          return json({
            client_id: `client-${registrations.length}`,
            redirect_uris: [redirectUri],
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            token_endpoint_auth_method: 'none',
          });
        }
        if (url === TOKEN_URL) {
          const params = new URLSearchParams(String(init?.body));
          // The token request must repeat the redirect URI of the authorization.
          if (params.get('redirect_uri') !== lastRedirectUri) {
            return json({ error: 'invalid_grant' }, 400);
          }
          return json({ access_token: 'new-token', token_type: 'Bearer' });
        }
        return json({}, 404);
      }),
    );

    // Plays the browser: follows the authorization URL to the redirect URI.
    mockOpenBrowserSecurely.mockImplementation(async (authUrl: string) => {
      const url = new URL(authUrl);
      lastRedirectUri = url.searchParams.get('redirect_uri') ?? undefined;
      const callback = new URL(lastRedirectUri!);
      lastCallbackPort = Number(callback.port);
      callback.searchParams.set('code', 'auth-code');
      callback.searchParams.set('state', url.searchParams.get('state')!);
      // The listener binds 127.0.0.1; the request goes there whatever the host.
      callback.hostname = '127.0.0.1';
      await hit(callback.toString());
    });
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    mockOpenBrowserSecurely.mockReset();
    if (blocker) {
      await new Promise<void>((resolve) => blocker!.close(() => resolve()));
      blocker = undefined;
    }
  });

  it('registers http://127.0.0.1 on the bound port and saves it with the client', async () => {
    const { storage, saved } = memoryStorage();

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(registrations).toHaveLength(1);
    expect(registrations[0]).toBe(
      `http://127.0.0.1:${lastCallbackPort}/oauth/callback`,
    );
    expect(lastRedirectUri).toBe(registrations[0]);
    expect(saved[0]).toMatchObject({
      clientId: 'client-1',
      redirectUri: registrations[0],
    });
  });

  it('reuses the stored client when the same port is free', async () => {
    const port = await freePort();
    const { storage, saved } = memoryStorage(storedClient(port, 'kept-client'));

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(registrations).toEqual([]);
    expect(lastCallbackPort).toBe(port);
    expect(lastRedirectUri).toBe(`http://127.0.0.1:${port}/oauth/callback`);
    expect(saved[0]).toMatchObject({
      clientId: 'kept-client',
      redirectUri: `http://127.0.0.1:${port}/oauth/callback`,
    });
  });

  it('listens on another port and registers again when the stored port is busy', async () => {
    blocker = http.createServer();
    await new Promise<void>((resolve) =>
      blocker!.listen({ port: 0, host: '127.0.0.1' }, resolve),
    );
    const busyPort = (blocker.address() as AddressInfo).port;
    const { storage, saved } = memoryStorage(
      storedClient(busyPort, 'old-client'),
    );

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(lastCallbackPort).not.toBe(busyPort);
    expect(registrations).toEqual([
      `http://127.0.0.1:${lastCallbackPort}/oauth/callback`,
    ]);
    expect(saved[0]).toMatchObject({
      clientId: 'client-1',
      redirectUri: registrations[0],
    });
  });

  it('falls back to localhost when the server refuses the 127.0.0.1 redirect', async () => {
    refuseIpRedirect = true;
    const { storage, saved } = memoryStorage();

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(registrations).toEqual([
      `http://localhost:${lastCallbackPort}/oauth/callback`,
    ]);
    expect(lastRedirectUri).toBe(registrations[0]);
    expect(saved[0]?.redirectUri).toBe(registrations[0]);
  });

  it('refuses a callback with the wrong state and closes the listener after the right one', async () => {
    const statuses: number[] = [];
    mockOpenBrowserSecurely.mockImplementation(async (authUrl: string) => {
      const url = new URL(authUrl);
      lastRedirectUri = url.searchParams.get('redirect_uri') ?? undefined;
      const callback = new URL(lastRedirectUri!);
      lastCallbackPort = Number(callback.port);
      callback.searchParams.set('code', 'forged-code');
      callback.searchParams.set('state', 'wrong-state');
      statuses.push(await hit(callback.toString()));
      callback.searchParams.set('code', 'auth-code');
      callback.searchParams.set('state', url.searchParams.get('state')!);
      statuses.push(await hit(callback.toString()));
    });
    const { storage } = memoryStorage();

    const token = await new MCPOAuthProvider(storage).authenticate(
      'o1-lists',
      oauthConfig(),
    );

    expect(statuses).toEqual([400, 200]);
    expect(token.accessToken).toBe('new-token');
    await expect(
      hit(`http://127.0.0.1:${lastCallbackPort}/oauth/callback`),
    ).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('does not reuse a stored client of another authorization server', async () => {
    const port = await freePort();
    const { storage } = memoryStorage({
      ...storedClient(port, 'other-client'),
      tokenUrl: 'https://other.example.com/token',
    });

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(registrations).toHaveLength(1);
    expect(lastRedirectUri).toBe(registrations[0]);
  });

  it('does not save a client that came with a secret for reuse', async () => {
    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        if (String(input) !== REGISTER_URL) return realFetch(input, init);
        const body = JSON.parse(String(init?.body)) as {
          redirect_uris: string[];
        };
        registrations.push(body.redirect_uris[0]);
        return json({
          client_id: 'confidential',
          client_secret: 'secret',
          redirect_uris: body.redirect_uris,
          grant_types: ['authorization_code'],
          response_types: ['code'],
          token_endpoint_auth_method: 'client_secret_post',
        });
      }),
    );
    const { storage, saved } = memoryStorage();

    await new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig());

    expect(saved[0]?.clientId).toBe('confidential');
    expect(saved[0]?.redirectUri).toBeUndefined();
  });

  it('stops reusing a stored client after a sign-in with it fails', async () => {
    const port = await freePort();
    const { storage, current } = memoryStorage(
      storedClient(port, 'dropped-client'),
    );
    mockOpenBrowserSecurely.mockImplementation(async (authUrl: string) => {
      const url = new URL(authUrl);
      const callback = new URL(url.searchParams.get('redirect_uri')!);
      callback.searchParams.set('error', 'invalid_client');
      callback.searchParams.set('state', url.searchParams.get('state')!);
      await hit(callback.toString());
    });

    await expect(
      new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig()),
    ).rejects.toThrow(/invalid_client/);

    expect(registrations).toEqual([]);
    expect(current()).toMatchObject({ clientId: 'dropped-client' });
    expect(current()?.redirectUri).toBeUndefined();
  });

  it('fails a pending sign-in when a newer one starts', async () => {
    const port = await freePort();
    const first = memoryStorage(storedClient(port, 'first-client'));
    mockOpenBrowserSecurely.mockImplementationOnce(async () => {});

    const pending = new MCPOAuthProvider(first.storage)
      .authenticate('o1-lists', oauthConfig())
      .then(
        () => undefined,
        (error: Error) => error.message,
      );
    await vi.waitFor(() =>
      expect(mockOpenBrowserSecurely).toHaveBeenCalledTimes(1),
    );

    const second = memoryStorage();
    await new MCPOAuthProvider(second.storage).authenticate(
      'o1-lists',
      oauthConfig(),
    );

    expect(await pending).toMatch(/replaced by a newer one/);
    expect(second.saved[0]?.token.accessToken).toBe('new-token');
  });

  it('closes the listener when registration fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: 'server_error' }, 500)),
    );
    const closeSpy = vi.spyOn(http.Server.prototype, 'close');
    const { storage } = memoryStorage();

    await expect(
      new MCPOAuthProvider(storage).authenticate('o1-lists', oauthConfig()),
    ).rejects.toThrow(/Client registration failed/);
    expect(mockOpenBrowserSecurely).not.toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalled();
    closeSpy.mockRestore();
  });
});
