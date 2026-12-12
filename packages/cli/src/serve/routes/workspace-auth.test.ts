/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { RequestHandler } from 'express';
import { AuthType } from '@organizaone/o1-code-core/utils/auth-type.js';
import {
  organizaoneLoginProvider,
  organizaoneO1gwProvider,
} from '@organizaone/o1-code-core/providers/presets/organizaone.js';
import {
  OrganizaOneLoginFlows,
  type LoginFlowDeps,
} from '../server/organizaone-login-flows.js';
import { registerWorkspaceAuthRoutes } from './workspace-auth.js';

const probeLocalServersMock = vi.hoisted(() => vi.fn());

vi.mock('@organizaone/o1-code-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@organizaone/o1-code-core')>()),
  probeLocalServers: probeLocalServersMock,
}));

function makeApp() {
  const app = express();
  const passThrough: RequestHandler = (_req, _res, next) => next();
  registerWorkspaceAuthRoutes(app, {
    mutate: () => passThrough,
    sendBridgeError: vi.fn(),
    boundWorkspace: '/work/bound',
    allowPrivateAuthBaseUrl: false,
  });
  return app;
}

describe('GET /workspace/auth/local-servers', () => {
  beforeEach(() => {
    probeLocalServersMock.mockReset();
  });

  it('answers with what the probes found on the daemon host', async () => {
    probeLocalServersMock.mockResolvedValue([
      {
        id: 'ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        running: true,
        models: ['llama3.2:3b'],
      },
      {
        id: 'lmstudio',
        baseUrl: 'http://127.0.0.1:1234/v1',
        running: false,
        models: [],
      },
    ]);

    const res = await request(makeApp()).get('/workspace/auth/local-servers');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: 'ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        running: true,
        models: ['llama3.2:3b'],
      },
      {
        id: 'lmstudio',
        baseUrl: 'http://127.0.0.1:1234/v1',
        running: false,
        models: [],
      },
    ]);
    expect(probeLocalServersMock).toHaveBeenCalledTimes(1);
  });

  it('probes again on every request', async () => {
    probeLocalServersMock.mockResolvedValue([]);
    const app = makeApp();
    await request(app).get('/workspace/auth/local-servers');
    await request(app).get('/workspace/auth/local-servers');
    expect(probeLocalServersMock).toHaveBeenCalledTimes(2);
  });
});

describe('POST /workspace/auth/provider', () => {
  it('allows the OrganizaOne API-key provider', async () => {
    const result = {
      v: 1 as const,
      providerId: 'organizaone',
      providerLabel: 'OrganizaOne',
      authType: AuthType.USE_OPENAI,
      message: 'Provider saved.',
    };
    const installAuthProvider = vi.fn(async () => result);
    const app = express();
    app.use(express.json());
    const passThrough: RequestHandler = (_req, _res, next) => next();
    registerWorkspaceAuthRoutes(app, {
      mutate: () => passThrough,
      sendBridgeError: vi.fn(),
      boundWorkspace: '/work/bound',
      allowPrivateAuthBaseUrl: false,
      installAuthProvider,
    });

    const res = await request(app)
      .post('/workspace/auth/provider')
      .send({ providerId: 'organizaone', apiKey: 'token' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(result);
    expect(installAuthProvider).toHaveBeenCalledExactlyOnceWith({
      providerId: 'organizaone',
      apiKey: 'token',
    });
  });

  it.each(['organizaone-login', 'organizaone-o1gw'])(
    'refuses a catalog entry requiring a dedicated connection flow: %s',
    async (providerId) => {
      const installAuthProvider = vi.fn();
      const app = express();
      app.use(express.json());
      const passThrough: RequestHandler = (_req, _res, next) => next();
      registerWorkspaceAuthRoutes(app, {
        mutate: () => passThrough,
        sendBridgeError: vi.fn(),
        boundWorkspace: '/work/bound',
        allowPrivateAuthBaseUrl: false,
        installAuthProvider,
      });

      const res = await request(app)
        .post('/workspace/auth/provider')
        .send({ providerId, apiKey: 'token' });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('unsupported_provider');
      expect(installAuthProvider).not.toHaveBeenCalled();
    },
  );
});

describe('account routes', () => {
  const signedIn = {
    v: 1 as const,
    signedIn: true,
    provider: 'OrganizaOne',
    organizaOne: true,
    via: 'sign-in' as const,
    deviceName: 'laptop',
    savedKey: true,
    tunnel: false,
  };

  function accountApp(options: {
    describeAccount?: () => Promise<
      typeof signedIn | { v: 1; signedIn: false }
    >;
    signOutAccount?: () => Promise<void>;
    strictGate?: RequestHandler;
  }) {
    const app = express();
    app.use(express.json());
    const passThrough: RequestHandler = (_req, _res, next) => next();
    const syncModelProvidersRuntime = vi.fn(async () => ({
      status: 'applied' as const,
    }));
    registerWorkspaceAuthRoutes(app, {
      mutate: (opts) =>
        opts?.strict && options.strictGate ? options.strictGate : passThrough,
      sendBridgeError: (res) => {
        res.status(500).json({ error: 'failed' });
      },
      boundWorkspace: '/work/bound',
      allowPrivateAuthBaseUrl: false,
      describeAccount: options.describeAccount,
      signOutAccount: options.signOutAccount,
      syncModelProvidersRuntime,
    });
    return { app, syncModelProvidersRuntime };
  }

  it('answers who the selected model is reached as', async () => {
    const { app } = accountApp({ describeAccount: async () => signedIn });
    const res = await request(app).get('/workspace/auth/account');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(signedIn);
  });

  it('reports not_implemented without the account deps', async () => {
    const { app } = accountApp({});
    expect((await request(app).get('/workspace/auth/account')).status).toBe(
      501,
    );
    expect((await request(app).post('/workspace/auth/sign-out')).status).toBe(
      501,
    );
  });

  it('signs out, syncs the runtime and answers with the account left', async () => {
    let state: typeof signedIn | { v: 1; signedIn: false } = signedIn;
    const signOutAccount = vi.fn(async () => {
      state = { v: 1, signedIn: false };
    });
    const { app, syncModelProvidersRuntime } = accountApp({
      describeAccount: async () => state,
      signOutAccount,
    });
    const res = await request(app).post('/workspace/auth/sign-out');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      v: 1,
      account: { v: 1, signedIn: false },
      runtimeSync: { status: 'applied' },
    });
    expect(signOutAccount).toHaveBeenCalledTimes(1);
    expect(syncModelProvidersRuntime).toHaveBeenCalledTimes(1);
  });

  it('keeps the sign-out behind the strict mutation gate', async () => {
    const signOutAccount = vi.fn(async () => undefined);
    const { app } = accountApp({
      describeAccount: async () => signedIn,
      signOutAccount,
      strictGate: (_req, res) => {
        res.status(401).json({ code: 'token_required' });
      },
    });
    expect((await request(app).post('/workspace/auth/sign-out')).status).toBe(
      401,
    );
    expect(signOutAccount).not.toHaveBeenCalled();
  });
});

describe('OrganizaOne sign-in routes', () => {
  const installResult = {
    v: 1 as const,
    providerId: 'organizaone-login',
    providerLabel: 'Sign in with your account',
    authType: AuthType.USE_ANTHROPIC,
    message: 'Provider saved.',
  };

  function fakeLoginDeps(): LoginFlowDeps {
    return {
      startDeviceAuthorization: vi.fn(async () => ({
        deviceCode: 'device-code',
        userCode: 'BCDFGHJK',
        verificationUri: 'https://id.organizaone.com/device',
        verificationUriComplete: 'https://id.organizaone.com/device?c=1',
        expiresAt: Date.now() + 60_000,
        intervalMs: 5_000,
      })),
      pollDeviceToken: vi.fn(async () => ({
        access: 'direct' as const,
        accessToken: 'secret-token',
        deviceId: 'dev-1',
        deviceName: 'o1-code on host',
        expiresAt: null,
      })),
      sleep: vi.fn(async () => undefined),
      defaultDeviceName: (host) => `o1-code on ${host}`,
      checkProviderKey: vi.fn(async () => ({
        status: 'ok' as const,
        models: [{ id: 'model-a' }],
      })),
      checkO1ConnectStore: vi.fn(async () => undefined),
      setupO1Connect: vi.fn(async () => ({})),
      openO1Connect: vi.fn(),
      setAsideUnreadableSecretStore: vi.fn(),
      describeO1ConnectError: (error) => ({ message: String(error) }),
      o1ConnectErrorCode: () => undefined,
      o1ConnectBaseUrlFor: (session) => session.baseUrl,
      fetch: vi.fn(),
      hostname: () => 'host',
    };
  }

  function makeLoginApp(options: {
    installAuthProvider?: ReturnType<typeof vi.fn>;
    strictDenied?: boolean;
  }) {
    const app = express();
    app.use(express.json());
    const passThrough: RequestHandler = (_req, _res, next) => next();
    const denied: RequestHandler = (_req, res) => {
      res.status(401).json({ code: 'token_required' });
    };
    registerWorkspaceAuthRoutes(app, {
      mutate: (opts) =>
        options.strictDenied && opts?.strict ? denied : passThrough,
      sendBridgeError: (res) => {
        res.status(500).json({ code: 'internal' });
      },
      boundWorkspace: '/work/bound',
      allowPrivateAuthBaseUrl: false,
      installAuthProvider: options.installAuthProvider as never,
      loginFlows: new OrganizaOneLoginFlows({
        findProvider: (id) =>
          [organizaoneLoginProvider, organizaoneO1gwProvider].find(
            (provider) => provider.id === id,
          ),
        loadDeps: async () => fakeLoginDeps(),
      }),
    });
    return app;
  }

  async function readyFlow(app: express.Application): Promise<string> {
    const started = await request(app)
      .post('/workspace/auth/sign-in')
      .send({ providerId: 'organizaone-login' });
    expect(started.status).toBe(200);
    const flowId = started.body.flowId as string;
    await vi.waitFor(async () => {
      const res = await request(app).get(
        `/workspace/auth/login-flows/${flowId}`,
      );
      expect(res.body.status).toBe('ready');
    });
    return flowId;
  }

  it('signs in on the daemon and saves the models with the token it kept', async () => {
    const installAuthProvider = vi.fn(async () => installResult);
    const app = makeLoginApp({ installAuthProvider });
    const flowId = await readyFlow(app);

    const status = await request(app).get(
      `/workspace/auth/login-flows/${flowId}`,
    );
    expect(status.body).toMatchObject({ status: 'ready', models: ['model-a'] });
    expect(JSON.stringify(status.body)).not.toContain('secret-token');

    const saved = await request(app)
      .post(`/workspace/auth/login-flows/${flowId}/complete`)
      .send({ modelIds: ['model-a'] });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(installResult);
    expect(installAuthProvider).toHaveBeenCalledExactlyOnceWith({
      providerId: 'organizaone-login',
      protocol: 'anthropic',
      apiKey: 'secret-token',
      credentialExtras: { expiresAt: null, deviceName: 'o1-code on host' },
      discoveredModels: [{ id: 'model-a' }],
      modelIds: ['model-a'],
    });

    const gone = await request(app).get(
      `/workspace/auth/login-flows/${flowId}`,
    );
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('flow_not_found');
  });

  it('refuses a save without models, and a provider without a sign-in', async () => {
    const installAuthProvider = vi.fn(async () => installResult);
    const app = makeLoginApp({ installAuthProvider });
    const flowId = await readyFlow(app);
    const empty = await request(app)
      .post(`/workspace/auth/login-flows/${flowId}/complete`)
      .send({ modelIds: [] });
    expect(empty.status).toBe(400);
    const wrong = await request(app)
      .post('/workspace/auth/sign-in')
      .send({ providerId: 'organizaone' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe('unsupported_provider');
    expect(installAuthProvider).not.toHaveBeenCalled();
  });

  it('keeps the flow when the install fails', async () => {
    const installAuthProvider = vi
      .fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(installResult);
    const app = makeLoginApp({ installAuthProvider });
    const flowId = await readyFlow(app);
    const failed = await request(app)
      .post(`/workspace/auth/login-flows/${flowId}/complete`)
      .send({ modelIds: ['model-a'] });
    expect(failed.status).not.toBe(200);
    const again = await request(app)
      .post(`/workspace/auth/login-flows/${flowId}/complete`)
      .send({ modelIds: ['model-a'] });
    expect(again.status).toBe(200);
  });

  it('cancels a flow with DELETE', async () => {
    const app = makeLoginApp({});
    const flowId = await readyFlow(app);
    const res = await request(app).delete(
      `/workspace/auth/login-flows/${flowId}`,
    );
    expect(res.status).toBe(204);
    const gone = await request(app).get(
      `/workspace/auth/login-flows/${flowId}`,
    );
    expect(gone.status).toBe(404);
  });

  it.each([
    ['post', '/workspace/auth/sign-in'],
    ['post', '/workspace/auth/connection'],
    ['get', '/workspace/auth/login-flows/x'],
    ['post', '/workspace/auth/login-flows/x/confirm'],
    ['post', '/workspace/auth/login-flows/x/retry'],
    ['post', '/workspace/auth/login-flows/x/set-aside-store'],
    ['post', '/workspace/auth/login-flows/x/complete'],
    ['delete', '/workspace/auth/login-flows/x'],
  ] as const)('requires operator authority: %s %s', async (method, path) => {
    const app = makeLoginApp({ strictDenied: true });
    const res = await request(app)[method](path).send({});
    expect(res.status).toBe(401);
  });
});
