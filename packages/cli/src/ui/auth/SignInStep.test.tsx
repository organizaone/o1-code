/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import {
  AuthType,
  organizaoneLoginProvider,
  organizaoneO1gwProvider,
} from '@organizaone/o1-code-core';
import { O1ConnectError } from '@organizaone/o1-code-core/providers/o1-connect/session.js';
import { renderWithProviders } from '../../test-utils/render.js';
import type { KeypressHandler, Key } from '../contexts/KeypressContext.js';
import { useKeypress } from '../hooks/useKeypress.js';
import { SignInStep } from './SignInStep.js';
import type { ProviderSetupFlow } from './useProviderSetupFlow.js';

const startMock = vi.hoisted(() => vi.fn());
const pollMock = vi.hoisted(() => vi.fn());
const checkMock = vi.hoisted(() => vi.fn());
const openBrowserMock = vi.hoisted(() => vi.fn());
const shouldLaunchMock = vi.hoisted(() => vi.fn());
const setupMock = vi.hoisted(() => vi.fn());
const openMock = vi.hoisted(() => vi.fn());
const checkStoreMock = vi.hoisted(() => vi.fn());

vi.mock(
  '@organizaone/o1-code-core/providers/organizaone-device-auth.js',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@organizaone/o1-code-core/providers/organizaone-device-auth.js')
    >()),
    startDeviceAuthorization: startMock,
    pollDeviceToken: pollMock,
  }),
);
vi.mock(
  '@organizaone/o1-code-core/providers/o1-connect/session.js',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@organizaone/o1-code-core/providers/o1-connect/session.js')
    >()),
    checkO1ConnectStore: checkStoreMock,
    setupO1Connect: setupMock,
    openO1Connect: openMock,
  }),
);
vi.mock('@organizaone/o1-code-core/utils/secure-browser-launcher.js', () => ({
  openBrowserSecurely: openBrowserMock,
  shouldLaunchBrowser: shouldLaunchMock,
}));
vi.mock(
  '@organizaone/o1-code-core/providers/model-discovery.js',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@organizaone/o1-code-core/providers/model-discovery.js')
    >()),
    checkProviderKey: checkMock,
  }),
);
vi.mock('../hooks/useKeypress.js');

let handlers: KeypressHandler[] = [];
const key = (name: string, sequence = name): Key =>
  ({
    name,
    sequence,
    ctrl: false,
    meta: false,
    shift: false,
    paste: false,
  }) as Key;
/** The handler of whatever rendered last: the list, the field, or the step. */
const press = (name: string, sequence = name) => {
  const handler = handlers.at(-1);
  if (!handler) throw new Error('no keypress handler');
  handler(key(name, sequence));
};
const type = (text: string) => {
  for (const char of text) press(char, char);
};

const authorization = {
  deviceCode: 'dev-1',
  userCode: 'BCDFGHJK',
  verificationUri: 'https://id.organizaone.com/device',
  verificationUriComplete: 'https://id.organizaone.com/device?code=BCDF-GHJK',
  expiresAt: Date.now() + 900_000,
  intervalMs: 5_000,
};

const direct = {
  access: 'direct' as const,
  accessToken: 'o1gw_token',
  deviceId: 'dev-9',
  deviceName: 'o1-code-on-BOX',
  expiresAt: '2027-01-01T12:00:00.000Z',
};

const fingerprints = ['3F9A-12C7-0000-1111', 'AB12-CD34-5678-90EF'];
const tunnel = {
  access: 'tunnel' as const,
  connectionCode: 'o1gw2.from-sign-in',
  fingerprints,
  connectionExpiresAt: '2026-12-12T12:30:00.000Z',
  deviceId: 'dev-10',
  deviceName: 'o1-code-on-BOX',
  expiresAt: '2027-01-01T12:00:00.000Z',
};
const info = { device: 'o1-code-on-BOX', url: 'https://api.organizaone.com' };
const session = {
  baseUrl: 'http://127.0.0.1:4242',
  openaiBaseUrl: 'http://127.0.0.1:4242/v1',
  apiKey: 'session-key',
  device: 'o1-code-on-BOX',
  close: vi.fn().mockResolvedValue(undefined),
};
const models = { status: 'ok', models: [{ id: 'claude-sonnet-4-5' }] };

function makeFlow(): ProviderSetupFlow {
  return {
    state: {
      provider: organizaoneLoginProvider,
      step: 'signIn',
      protocol: AuthType.USE_ANTHROPIC,
      baseUrl: 'https://api.organizaone.com',
    },
    submitSignIn: vi.fn(),
    submitConnection: vi.fn(),
    goBack: vi.fn(),
  } as unknown as ProviderSetupFlow;
}

const settle = async () => {
  await act(async () => {});
  await act(async () => {});
};

function render(flow = makeFlow()) {
  return {
    flow,
    ...renderWithProviders(
      <SignInStep config={organizaoneLoginProvider} flow={flow} />,
    ),
  };
}

/** Picks the access on the first screen: Direct is first, O1-Connect second. */
async function choose(access: 'direct' | 'tunnel') {
  await act(async () => {
    if (access === 'tunnel') press('down');
  });
  await act(async () => {
    press('return', '\r');
  });
  await settle();
}

async function answer(text: string) {
  await act(async () => {
    type(text);
    press('return', '\r');
  });
  await settle();
}

describe('SignInStep', () => {
  beforeEach(() => {
    handlers = [];
    for (const mock of [
      startMock,
      pollMock,
      checkMock,
      openBrowserMock,
      shouldLaunchMock,
      setupMock,
      openMock,
      checkStoreMock,
    ]) {
      mock.mockReset();
    }
    session.close.mockClear();
    vi.mocked(useKeypress).mockImplementation((handler, options) => {
      if (options?.isActive) handlers.push(handler);
    });
    openBrowserMock.mockResolvedValue(undefined);
    shouldLaunchMock.mockReturnValue(false);
    startMock.mockResolvedValue(authorization);
    checkMock.mockResolvedValue(models);
    checkStoreMock.mockResolvedValue(undefined);
    openMock.mockResolvedValue(session);
    setupMock.mockImplementation(
      async (
        _code: string,
        options: {
          onFingerprint: (
            fps: string[],
            i: typeof info,
          ) => boolean | Promise<boolean>;
        },
      ) => {
        const confirmed = await options.onFingerprint(fingerprints, info);
        if (!confirmed) {
          throw new O1ConnectError('fingerprint_rejected', 'rejected');
        }
        return { ...info, fingerprints };
      },
    );
  });

  it('asks how to connect first, with Direct as the default', async () => {
    const { lastFrame, unmount } = render();
    await settle();
    expect(lastFrame()).toContain('How should this app connect?');
    expect(lastFrame()).toContain('Direct');
    expect(lastFrame()).toContain(
      'Through O1-Connect (for networks that inspect traffic)',
    );
    expect(startMock).not.toHaveBeenCalled();
    unmount();
  });

  it('starts directly, shows the code and the page, opens the browser, and hands the token to the flow', async () => {
    shouldLaunchMock.mockReturnValue(true);
    let approve: (value: typeof direct) => void = () => {};
    pollMock.mockReturnValue(
      new Promise<typeof direct>((resolve) => {
        approve = resolve;
      }),
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('direct');

    expect(startMock.mock.calls[0]![0]).toMatchObject({
      baseUrl: 'https://api.organizaone.com',
      deviceName: expect.stringMatching(/^o1-code on /),
      access: 'direct',
    });
    expect(lastFrame()).toContain('BCDF-GHJK');
    expect(lastFrame()).toContain(
      'https://id.organizaone.com/device?code=BCDF-GHJK',
    );
    expect(lastFrame()).toContain('Waiting for your approval');
    expect(lastFrame()).not.toContain('Keep the approval page open');
    expect(openBrowserMock).toHaveBeenCalledWith(
      'https://id.organizaone.com/device?code=BCDF-GHJK',
    );

    await act(async () => {
      approve(direct);
    });
    await settle();

    expect(checkMock).toHaveBeenCalledWith(
      expect.objectContaining({
        protocol: 'anthropic',
        baseUrl: 'https://api.organizaone.com',
        apiKey: 'o1gw_token',
      }),
    );
    expect(flow.submitSignIn).toHaveBeenCalledWith(direct, models);
    expect(setupMock).not.toHaveBeenCalled();
    unmount();
  });

  it('asks for the tunnel, sets it up from the code with every fingerprint confirmed, and saves no token', async () => {
    pollMock.mockResolvedValue(tunnel);
    const { flow, lastFrame, unmount } = render();
    await settle();
    // The waiting screen is seen before the approval arrives.
    let approve: (value: typeof tunnel) => void = () => {};
    pollMock.mockReturnValue(
      new Promise<typeof tunnel>((resolve) => {
        approve = resolve;
      }),
    );
    await choose('tunnel');
    expect(startMock.mock.calls[0]![0]).toMatchObject({ access: 'tunnel' });
    expect(lastFrame()).toContain('BCDF-GHJK');
    expect(lastFrame()).toContain(
      'Keep the approval page open: you will compare fingerprints',
    );

    await act(async () => {
      approve(tunnel);
    });
    await settle();

    expect(checkStoreMock).toHaveBeenCalledTimes(1);
    expect(setupMock).toHaveBeenCalledWith(
      'o1gw2.from-sign-in',
      expect.objectContaining({ onFingerprint: expect.any(Function) }),
    );
    expect(lastFrame()).toContain('Approved through O1-Connect');
    expect(lastFrame()).toContain('3F9A-12C7-0000-1111');
    expect(lastFrame()).toContain('AB12-CD34-5678-90EF');
    expect(lastFrame()).toContain('Type yes');

    await answer('yes');
    await settle();

    expect(openMock).toHaveBeenCalledTimes(1);
    expect(checkMock).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://127.0.0.1:4242',
        apiKey: 'session-key',
      }),
    );
    expect(session.close).toHaveBeenCalledTimes(1);
    expect(flow.submitConnection).toHaveBeenCalledWith(
      models,
      organizaoneO1gwProvider,
    );
    expect(flow.submitSignIn).not.toHaveBeenCalled();
    // The code went to the library and nowhere else: not the key check.
    for (const [options] of checkMock.mock.calls) {
      expect(JSON.stringify(options)).not.toContain('o1gw2.');
    }
    unmount();
  });

  it('follows the page when it switched a direct request to O1-Connect', async () => {
    pollMock.mockResolvedValue(tunnel);
    const { flow, unmount } = render();
    await settle();
    await choose('direct');
    expect(startMock.mock.calls[0]![0]).toMatchObject({ access: 'direct' });
    expect(setupMock).toHaveBeenCalledWith(
      'o1gw2.from-sign-in',
      expect.anything(),
    );
    await answer('yes');
    await settle();
    expect(flow.submitConnection).toHaveBeenCalledWith(
      models,
      organizaoneO1gwProvider,
    );
    expect(flow.submitSignIn).not.toHaveBeenCalled();
    unmount();
  });

  it('follows the page when it switched a tunnel request to Direct', async () => {
    pollMock.mockResolvedValue(direct);
    const { flow, unmount } = render();
    await settle();
    await choose('tunnel');
    expect(startMock.mock.calls[0]![0]).toMatchObject({ access: 'tunnel' });
    expect(setupMock).not.toHaveBeenCalled();
    expect(flow.submitSignIn).toHaveBeenCalledWith(direct, models);
    expect(flow.submitConnection).not.toHaveBeenCalled();
    unmount();
  });

  it('saves nothing when the fingerprints are not confirmed, and signs in again through the tunnel', async () => {
    pollMock.mockResolvedValue(tunnel);
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    await answer('no');
    expect(lastFrame()).toContain('Nothing was saved');
    expect(lastFrame()).toContain('enter sign in again');
    expect(openMock).not.toHaveBeenCalled();
    expect(flow.submitConnection).not.toHaveBeenCalled();
    expect(flow.submitSignIn).not.toHaveBeenCalled();

    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(lastFrame()).toContain('How should this app connect?');
    // O1-Connect stays selected: enter asks for the tunnel again.
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(startMock).toHaveBeenCalledTimes(2);
    expect(startMock.mock.calls[1]![0]).toMatchObject({ access: 'tunnel' });
    unmount();
  });

  it('answers no for the user who leaves while the fingerprints are shown', async () => {
    pollMock.mockResolvedValue(tunnel);
    let answered: unknown = 'pending';
    setupMock.mockImplementation(
      async (
        _code: string,
        options: { onFingerprint: (f: string[], i: typeof info) => unknown },
      ) => {
        answered = await options.onFingerprint(fingerprints, info);
        throw new O1ConnectError('fingerprint_rejected', 'rejected');
      },
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    expect(lastFrame()).toContain('Type yes');
    unmount();
    await settle();
    expect(answered).toBe(false);
    expect(flow.submitConnection).not.toHaveBeenCalled();
  });

  it('tells the user to check the device when someone else used the code', async () => {
    pollMock.mockResolvedValue(tunnel);
    setupMock.mockImplementation(
      async (
        _code: string,
        options: { onFingerprint: (f: string[], i: typeof info) => unknown },
      ) => {
        await options.onFingerprint(fingerprints, info);
        throw new O1ConnectError('code_used', 'used');
      },
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    await answer('yes');
    const frame = lastFrame()!.replace(/\s+/g, ' ');
    expect(frame).toContain('Someone used');
    expect(frame).toContain('/account › My devices');
    expect(frame).toContain('Disconnect');
    expect(frame).toContain('enter sign in again');
    expect(flow.submitConnection).not.toHaveBeenCalled();
    unmount();
  });

  it('warns of an interception and never falls back to Direct', async () => {
    pollMock.mockResolvedValue(tunnel);
    setupMock.mockRejectedValue(
      new O1ConnectError('identity_mismatch', 'mismatch'),
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    const frame = lastFrame()!.replace(/\s+/g, ' ');
    expect(frame).toContain('intercepting');
    expect(frame).toContain('Do not use a direct connection');
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(startMock).toHaveBeenCalledTimes(2);
    expect(startMock.mock.calls[1]![0]).toMatchObject({ access: 'tunnel' });
    expect(flow.submitSignIn).not.toHaveBeenCalled();
    unmount();
  });

  it('after an interception neither offers nor takes the direct way', async () => {
    pollMock.mockResolvedValueOnce(tunnel).mockResolvedValueOnce(direct);
    setupMock.mockRejectedValue(
      new O1ConnectError('identity_mismatch', 'mismatch'),
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(lastFrame()).toContain('Through O1-Connect');
    expect(lastFrame()).not.toContain('Direct');
    // The page may still approve directly: the token is not used.
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    const frame = lastFrame()!.replace(/\s+/g, ' ');
    expect(frame).toContain('does not use one here');
    expect(frame).toContain('Disconnect');
    expect(checkMock).not.toHaveBeenCalled();
    expect(flow.submitSignIn).not.toHaveBeenCalled();
    unmount();
  });

  it('tries the same code again when the tunnel could not be opened', async () => {
    pollMock.mockResolvedValue(tunnel);
    setupMock.mockRejectedValueOnce(
      new O1ConnectError('tunnel_unavailable', 'down'),
    );
    const { flow, lastFrame, unmount } = render();
    await settle();
    await choose('tunnel');
    expect(lastFrame()).toContain('try again later');
    expect(lastFrame()).toContain('enter try again');
    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(setupMock).toHaveBeenCalledTimes(2);
    expect(setupMock.mock.calls[1]![0]).toBe('o1gw2.from-sign-in');
    expect(startMock).toHaveBeenCalledTimes(1);
    await answer('yes');
    await settle();
    expect(flow.submitConnection).toHaveBeenCalled();
    unmount();
  });

  it('tells the user to open the page elsewhere when no browser can be launched', async () => {
    pollMock.mockReturnValue(new Promise(() => {}));
    const { lastFrame, unmount } = render();
    await settle();
    await choose('direct');
    expect(lastFrame()).toContain('Open this address on any device');
    expect(openBrowserMock).not.toHaveBeenCalled();
    unmount();
  });

  it('shows the reason when the sign-in fails and tries again on enter', async () => {
    startMock
      .mockRejectedValueOnce(
        new Error('OrganizaOne cannot start a sign-in right now.'),
      )
      .mockResolvedValue(authorization);
    pollMock.mockReturnValue(new Promise(() => {}));
    const { lastFrame, unmount } = render();
    await settle();
    await choose('direct');
    expect(lastFrame()).toContain('cannot start a sign-in');
    expect(lastFrame()).toContain('enter try again');

    await act(async () => {
      press('return', '\r');
    });
    await settle();
    expect(startMock).toHaveBeenCalledTimes(2);
    expect(startMock.mock.calls[1]![0]).toMatchObject({ access: 'direct' });
    expect(lastFrame()).toContain('BCDF-GHJK');
    unmount();
  });

  it('cancels the wait and goes back on escape', async () => {
    pollMock.mockImplementation(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const { flow, unmount } = render();
    await settle();
    await choose('direct');
    await act(async () => {
      press('escape');
    });
    expect(flow.goBack).toHaveBeenCalled();
    expect(flow.submitSignIn).not.toHaveBeenCalled();
    unmount();
  });
});
