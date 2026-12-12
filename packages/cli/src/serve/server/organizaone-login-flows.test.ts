/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it, vi } from 'vitest';
import {
  organizaoneLoginProvider,
  organizaoneO1gwProvider,
  organizaoneProvider,
} from '@organizaone/o1-code-core/providers/presets/organizaone.js';
import type { ProviderConfig } from '@organizaone/o1-code-core/providers/types.js';
import type { DeviceAuthorization } from '@organizaone/o1-code-core/providers/organizaone-device-auth.js';
import {
  LoginFlowError,
  OrganizaOneLoginFlows,
  type LoginFlowDeps,
  type LoginFlowInstall,
  type LoginFlowSnapshot,
} from './organizaone-login-flows.js';

const PROVIDERS: ProviderConfig[] = [
  organizaoneProvider,
  organizaoneLoginProvider,
  organizaoneO1gwProvider,
];

const AUTHORIZATION: DeviceAuthorization = {
  deviceCode: 'device-code',
  userCode: 'BCDFGHJK',
  verificationUri: 'https://id.organizaone.com/device',
  verificationUriComplete: 'https://id.organizaone.com/device?code=BCDFGHJK',
  expiresAt: Date.now() + 60_000,
  intervalMs: 5_000,
};

class LibraryError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeDeps(overrides: Partial<LoginFlowDeps> = {}): LoginFlowDeps {
  return {
    startDeviceAuthorization: vi.fn(async () => AUTHORIZATION),
    pollDeviceToken: vi.fn(async () => ({
      access: 'direct' as const,
      accessToken: 'secret-token',
      deviceId: 'dev-1',
      deviceName: 'o1-code on host',
      expiresAt: '2027-01-01T00:00:00Z',
    })),
    sleep: vi.fn(async () => undefined),
    defaultDeviceName: (host) => `o1-code on ${host}`,
    checkProviderKey: vi.fn(async () => ({
      status: 'ok' as const,
      models: [{ id: 'model-a' }, { id: 'model-b' }],
    })),
    checkO1ConnectStore: vi.fn(async () => undefined),
    setupO1Connect: vi.fn(async (_code, options) => {
      const confirmed = await options.onFingerprint(['fp-1', 'fp-2'], {
        device: 'laptop',
        url: 'https://gw.example.com',
      });
      if (!confirmed) throw new LibraryError('fingerprint_rejected');
      return {};
    }),
    openO1Connect: vi.fn(async () => ({
      baseUrl: 'http://127.0.0.1:4000',
      openaiBaseUrl: 'http://127.0.0.1:4000/v1',
      apiKey: 'session-key',
      device: 'laptop',
      openRemote: vi.fn(),
      close: vi.fn(async () => undefined),
    })),
    setAsideUnreadableSecretStore: vi.fn(async () => 'file.bak'),
    describeO1ConnectError: (error) => ({
      message: error instanceof Error ? `described: ${error.message}` : '',
      ...(error instanceof LibraryError && error.code === 'tunnel_unavailable'
        ? { retrySameCode: true }
        : {}),
      ...(error instanceof LibraryError && error.code === 'unreadable'
        ? { unreadableSecretFile: '/home/user/.o1-code/secrets.json' }
        : {}),
    }),
    o1ConnectErrorCode: (error) =>
      error instanceof LibraryError ? error.code : undefined,
    o1ConnectBaseUrlFor: (session, authType) =>
      String(authType) === 'openai' ? session.openaiBaseUrl : session.baseUrl,
    fetch: vi.fn(),
    hostname: () => 'host',
    ...overrides,
  };
}

function flowsWith(deps: LoginFlowDeps) {
  return new OrganizaOneLoginFlows({
    findProvider: (id) => PROVIDERS.find((provider) => provider.id === id),
    loadDeps: async () => deps,
  });
}

async function until(
  flows: OrganizaOneLoginFlows,
  flowId: string,
  status: LoginFlowSnapshot['status'],
): Promise<LoginFlowSnapshot> {
  await vi.waitFor(() => {
    expect(flows.get(flowId).status).toBe(status);
  });
  return flows.get(flowId);
}

describe('OrganizaOneLoginFlows: account sign-in', () => {
  it('shows the code, waits for the approval and lists the models', async () => {
    const approval =
      deferred<Awaited<ReturnType<LoginFlowDeps['pollDeviceToken']>>>();
    const deps = fakeDeps({ pollDeviceToken: vi.fn(() => approval.promise) });
    const flows = flowsWith(deps);
    const started = flows.startSignIn({ providerId: 'organizaone-login' });

    const waiting = await until(flows, started.flowId, 'waiting');
    expect(waiting).toMatchObject({
      kind: 'sign-in',
      userCode: 'BCDFGHJK',
      verificationUriComplete: AUTHORIZATION.verificationUriComplete,
    });
    expect(deps.startDeviceAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'https://api.organizaone.com',
        deviceName: 'o1-code on host',
      }),
    );

    approval.resolve({
      access: 'direct',
      accessToken: 'secret-token',
      deviceId: 'dev-1',
      deviceName: 'o1-code on host',
      expiresAt: null,
    });
    const ready = await until(flows, started.flowId, 'ready');
    expect(ready).toMatchObject({ models: ['model-a', 'model-b'] });
    // The token stays in the daemon: no snapshot carries it.
    expect(JSON.stringify(ready)).not.toContain('secret-token');
    expect(JSON.stringify(waiting)).not.toContain('device-code');
  });

  it('hands the token to the install once, and forgets the flow after it', async () => {
    const flows = flowsWith(fakeDeps());
    const { flowId } = flows.startSignIn({
      providerId: 'organizaone-login',
      protocol: 'openai',
    });
    await until(flows, flowId, 'ready');
    const install = vi.fn(async () => 'saved');
    await expect(flows.complete(flowId, install)).resolves.toBe('saved');
    expect(install).toHaveBeenCalledWith({
      providerId: 'organizaone-login',
      protocol: 'openai',
      apiKey: 'secret-token',
      credentialExtras: {
        expiresAt: '2027-01-01T00:00:00Z',
        deviceName: 'o1-code on host',
      },
      discoveredModels: [{ id: 'model-a' }, { id: 'model-b' }],
    });
    expect(() => flows.get(flowId)).toThrow(LoginFlowError);
  });

  it('keeps a ready flow when the install fails, so the save can run again', async () => {
    const flows = flowsWith(fakeDeps());
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    await until(flows, flowId, 'ready');
    await expect(
      flows.complete(flowId, async () => {
        throw new Error('disk full');
      }),
    ).rejects.toThrow('disk full');
    expect(flows.get(flowId).status).toBe('ready');
  });

  it('refuses a provider without a sign-in and a protocol it does not speak', () => {
    const flows = flowsWith(fakeDeps());
    expect(() => flows.startSignIn({ providerId: 'organizaone' })).toThrow(
      expect.objectContaining({ code: 'unsupported_provider' }),
    );
    expect(() => flows.startSignIn({ providerId: 'organizaone-o1gw' })).toThrow(
      expect.objectContaining({ code: 'unsupported_provider' }),
    );
    expect(() =>
      flows.startSignIn({
        providerId: 'organizaone-login',
        protocol: 'gemini',
      }),
    ).toThrow(expect.objectContaining({ code: 'unsupported_protocol' }));
  });

  it('refuses an approval page that is not https', async () => {
    const flows = flowsWith(
      fakeDeps({
        startDeviceAuthorization: vi.fn(async () => ({
          ...AUTHORIZATION,
          verificationUriComplete: 'javascript:alert(1)',
        })),
      }),
    );
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    const failed = await until(flows, flowId, 'error');
    expect(failed).toMatchObject({ retry: true });
    expect(JSON.stringify(failed)).not.toContain('javascript:');
  });

  it('starting a new flow cancels the one before', async () => {
    const pending = deferred<never>();
    const deps = fakeDeps({ pollDeviceToken: vi.fn(() => pending.promise) });
    const flows = flowsWith(deps);
    const first = flows.startSignIn({ providerId: 'organizaone-login' });
    await until(flows, first.flowId, 'waiting');
    const signal = vi.mocked(deps.pollDeviceToken).mock.calls[0][0].signal;
    const second = flows.startSignIn({ providerId: 'organizaone-login' });
    expect(signal?.aborted).toBe(true);
    expect(() => flows.get(first.flowId)).toThrow(
      expect.objectContaining({ code: 'flow_not_found' }),
    );
    expect(flows.get(second.flowId).flowId).toBe(second.flowId);
  });

  it('cancel stops the poll and drops the flow; a stranger id changes nothing', async () => {
    const pending = deferred<never>();
    const deps = fakeDeps({ pollDeviceToken: vi.fn(() => pending.promise) });
    const flows = flowsWith(deps);
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    await until(flows, flowId, 'waiting');
    flows.cancel('another-id');
    expect(flows.get(flowId).status).toBe('waiting');
    flows.cancel(flowId);
    expect(
      vi.mocked(deps.pollDeviceToken).mock.calls[0][0].signal?.aborted,
    ).toBe(true);
    expect(() => flows.get(flowId)).toThrow(LoginFlowError);
  });

  it('a failed sign-in may start again under the same id', async () => {
    const poll = vi
      .fn<LoginFlowDeps['pollDeviceToken']>()
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValue({
        access: 'direct',
        accessToken: 'secret-token',
        deviceId: 'dev-1',
        deviceName: '',
        expiresAt: null,
      });
    const flows = flowsWith(fakeDeps({ pollDeviceToken: poll }));
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    expect(await until(flows, flowId, 'error')).toMatchObject({
      message: 'denied',
      retry: true,
    });
    flows.retry(flowId);
    await until(flows, flowId, 'ready');
  });

  const TUNNEL_GRANT = {
    access: 'tunnel' as const,
    connectionCode: 'o1gw2.from-sign-in',
    fingerprints: ['fp-1', 'fp-2'],
    connectionExpiresAt: '2026-12-12T12:30:00.000Z',
    deviceId: 'dev-2',
    deviceName: 'o1-code-on-host',
    expiresAt: '2027-01-01T00:00:00Z',
  };

  it('sets up the tunnel when the page approved through O1-Connect, and installs the tunnelled preset', async () => {
    const deps = fakeDeps({ pollDeviceToken: vi.fn(async () => TUNNEL_GRANT) });
    const flows = flowsWith(deps);
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    const confirm = await until(flows, flowId, 'confirm');
    expect(confirm).toMatchObject({ fingerprints: ['fp-1', 'fp-2'] });
    expect(JSON.stringify(confirm)).not.toContain('o1gw2.');
    expect(vi.mocked(deps.setupO1Connect).mock.calls[0][0]).toBe(
      'o1gw2.from-sign-in',
    );
    flows.confirm(flowId, true);
    await until(flows, flowId, 'ready');
    const install = vi.fn(async (_request: LoginFlowInstall) => 'saved');
    await flows.complete(flowId, install);
    expect(install).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'organizaone-o1gw', apiKey: '' }),
    );
    expect(install.mock.calls[0][0]).not.toHaveProperty('credentialExtras');
  });

  it('describes a failed setup from a sign-in as one, and only retries the same code when it was not spent', async () => {
    const describeError = vi.fn((error: unknown) => ({
      message: error instanceof Error ? `described: ${error.message}` : '',
      ...(error instanceof LibraryError && error.code === 'tunnel_unavailable'
        ? { retrySameCode: true }
        : {}),
    }));
    const deps = fakeDeps({
      pollDeviceToken: vi.fn(async () => TUNNEL_GRANT),
      setupO1Connect: vi
        .fn<LoginFlowDeps['setupO1Connect']>()
        .mockRejectedValueOnce(new LibraryError('tunnel_unavailable'))
        .mockRejectedValueOnce(new LibraryError('code_used')),
      describeO1ConnectError: describeError,
    });
    const flows = flowsWith(deps);
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    expect(await until(flows, flowId, 'error')).toMatchObject({ retry: true });
    expect(describeError).toHaveBeenLastCalledWith(expect.anything(), {
      stage: 'setup',
      code: 'o1gw2.from-sign-in',
      origin: 'sign-in',
    });
    flows.retry(flowId);
    const used = await until(flows, flowId, 'error');
    expect(used).toMatchObject({ message: 'described: code_used' });
    expect(used).not.toHaveProperty('retry');
    expect(vi.mocked(deps.setupO1Connect).mock.calls[1][0]).toBe(
      'o1gw2.from-sign-in',
    );
    expect(deps.pollDeviceToken).toHaveBeenCalledTimes(1);
  });
});

describe('OrganizaOneLoginFlows: connection code', () => {
  it('asks for the fingerprints, enrols on yes and lists the models through the tunnel', async () => {
    const deps = fakeDeps();
    const flows = flowsWith(deps);
    const { flowId } = flows.startConnection({
      providerId: 'organizaone-o1gw',
      protocol: 'openai',
      code: '  o1gw2.secret  ',
    });
    const confirm = await until(flows, flowId, 'confirm');
    expect(confirm).toMatchObject({
      device: 'laptop',
      url: 'https://gw.example.com',
      fingerprints: ['fp-1', 'fp-2'],
    });
    expect(deps.checkO1ConnectStore).toHaveBeenCalledOnce();
    expect(vi.mocked(deps.setupO1Connect).mock.calls[0][0]).toBe(
      'o1gw2.secret',
    );

    flows.confirm(flowId, true);
    expect(await until(flows, flowId, 'ready')).toMatchObject({
      models: ['model-a', 'model-b'],
    });
    expect(deps.checkProviderKey).toHaveBeenCalledWith(
      expect.objectContaining({
        protocol: 'openai',
        baseUrl: 'http://127.0.0.1:4000/v1',
        apiKey: 'session-key',
      }),
    );
    const install = vi.fn(async (_request: LoginFlowInstall) => 'saved');
    await flows.complete(flowId, install);
    expect(install).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'organizaone-o1gw',
        apiKey: '',
      }),
    );
    expect(install.mock.calls[0][0]).not.toHaveProperty('credentialExtras');
  });

  it('saves nothing when the fingerprints are rejected', async () => {
    const flows = flowsWith(fakeDeps());
    const { flowId } = flows.startConnection({
      providerId: 'organizaone-o1gw',
      code: 'o1gw2.secret',
    });
    await until(flows, flowId, 'confirm');
    flows.confirm(flowId, false);
    const failed = await until(flows, flowId, 'error');
    expect(failed).toMatchObject({
      message: 'described: fingerprint_rejected',
    });
    expect(failed).not.toHaveProperty('retry');
  });

  it('takes only the code text, never a path', () => {
    const flows = flowsWith(fakeDeps());
    expect(() =>
      flows.startConnection({ providerId: 'organizaone-o1gw', code: '' }),
    ).toThrow(expect.objectContaining({ code: 'invalid_code' }));
    expect(() =>
      flows.startConnection({ providerId: 'organizaone-o1gw', code: 42 }),
    ).toThrow(expect.objectContaining({ code: 'invalid_code' }));
    expect(() =>
      flows.startConnection({
        providerId: 'organizaone-o1gw',
        code: 'x'.repeat(9000),
      }),
    ).toThrow(expect.objectContaining({ code: 'invalid_code' }));
  });

  it('offers to set an unreadable store aside, by the path the store reported', async () => {
    const check = vi
      .fn<LoginFlowDeps['checkO1ConnectStore']>()
      .mockRejectedValueOnce(new LibraryError('unreadable'))
      .mockResolvedValue(undefined);
    const deps = fakeDeps({ checkO1ConnectStore: check });
    const flows = flowsWith(deps);
    const { flowId } = flows.startConnection({
      providerId: 'organizaone-o1gw',
      code: 'o1gw2.secret',
    });
    const failed = await until(flows, flowId, 'error');
    expect(failed).toMatchObject({ unreadableStore: true });
    expect(JSON.stringify(failed)).not.toContain('secrets.json');
    flows.setAsideStore(flowId);
    await until(flows, flowId, 'confirm');
    expect(deps.setAsideUnreadableSecretStore).toHaveBeenCalledWith(
      '/home/user/.o1-code/secrets.json',
    );
  });

  it('tries the tunnel again after the code was spent, without the code', async () => {
    const open = vi
      .fn<LoginFlowDeps['openO1Connect']>()
      .mockRejectedValueOnce(new LibraryError('tunnel_unavailable'));
    const deps = fakeDeps();
    open.mockImplementation(fakeDeps().openO1Connect);
    const flows = flowsWith({ ...deps, openO1Connect: open });
    const { flowId } = flows.startConnection({
      providerId: 'organizaone-o1gw',
      code: 'o1gw2.secret',
    });
    await until(flows, flowId, 'confirm');
    flows.confirm(flowId, true);
    expect(await until(flows, flowId, 'error')).toMatchObject({ retry: true });
    flows.retry(flowId);
    await until(flows, flowId, 'ready');
    expect(deps.setupO1Connect).toHaveBeenCalledOnce();
  });

  it('lets an enrolment that spends the code finish before a cancel or a new flow', async () => {
    const enrolled = deferred<void>();
    const deps = fakeDeps({
      setupO1Connect: vi.fn(async (_code, options) => {
        await options.onFingerprint(['fp-1'], {
          device: 'laptop',
          url: 'https://gw.example.com',
        });
        await enrolled.promise;
        return {};
      }),
    });
    const flows = flowsWith(deps);
    const { flowId } = flows.startConnection({
      providerId: 'organizaone-o1gw',
      code: 'o1gw2.secret',
    });
    await until(flows, flowId, 'confirm');
    flows.confirm(flowId, true);
    expect(flows.get(flowId)).toMatchObject({ stage: 'enrolling' });
    expect(() =>
      flows.startSignIn({ providerId: 'organizaone-login' }),
    ).toThrow(expect.objectContaining({ code: 'flow_state' }));
    flows.cancel(flowId);
    expect(flows.get(flowId).status).toBe('working');
    enrolled.resolve();
    await vi.waitFor(() => {
      expect(() => flows.get(flowId)).toThrow(LoginFlowError);
    });
    expect(deps.openO1Connect).not.toHaveBeenCalled();
  });

  it('confirm refuses a flow that is not asking', async () => {
    const flows = flowsWith(fakeDeps());
    const { flowId } = flows.startSignIn({ providerId: 'organizaone-login' });
    await until(flows, flowId, 'ready');
    expect(() => flows.confirm(flowId, true)).toThrow(
      expect.objectContaining({ code: 'flow_state' }),
    );
  });
});
