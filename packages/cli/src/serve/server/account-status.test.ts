/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(
  () =>
    new Map<
      string,
      {
        apiKey: string;
        savedAt: string;
        deviceName?: string;
        expiresAt?: string;
      }
    >(),
);
const withdrawn = vi.hoisted(() => [] as string[]);
const logoutProviderMock = vi.hoisted(() => vi.fn());

vi.mock(
  '@organizaone/o1-code-core/providers/credential-store.js',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@organizaone/o1-code-core/providers/credential-store.js')
    >()),
    readCredential: (id: string) => store.get(id),
    isExportedCredentialEnv: () => false,
    withdrawExportedCredential: (key: string) => withdrawn.push(key),
  }),
);
vi.mock('../../commands/auth.js', () => ({
  logoutProvider: logoutProviderMock,
}));

const { describeActiveAccount, signOutActiveAccount } = await import(
  './account-status.js'
);

const organizaOneEntry = {
  id: 'claude-fable-5-1',
  baseUrl: 'https://api.organizaone.com',
  envKey: 'ORGANIZAONE_API_KEY',
  credential: 'organizaone',
};

describe('describeActiveAccount', () => {
  beforeEach(() => {
    store.clear();
    withdrawn.length = 0;
    logoutProviderMock.mockReset();
  });

  it('reads nobody when no provider is selected', () => {
    expect(describeActiveAccount({}, {}).status).toEqual({
      v: 1,
      signedIn: false,
    });
  });

  it('names the account sign-in, its device and the account page', () => {
    store.set('organizaone', {
      apiKey: 'secret-key',
      savedAt: '2026-12-07T00:00:00Z',
      deviceName: 'laptop',
      expiresAt: '2027-03-01T00:00:00Z',
    });
    const { status, credentialIds } = describeActiveAccount(
      {
        selectedType: 'anthropic',
        modelName: 'claude-fable-5-1',
        modelProviders: { anthropic: [organizaOneEntry] },
      },
      {},
    );
    expect(status).toEqual({
      v: 1,
      signedIn: true,
      provider: 'OrganizaOne',
      organizaOne: true,
      via: 'sign-in',
      modelId: 'claude-fable-5-1',
      deviceName: 'laptop',
      keyExpiresAt: '2027-03-01T00:00:00Z',
      accountUrl: 'https://api.organizaone.com/account',
      savedKey: true,
      tunnel: false,
    });
    expect(JSON.stringify(status)).not.toContain('secret-key');
    expect(credentialIds).toEqual(['organizaone']);
  });

  it('leaves a key set outside o1-code to the environment', () => {
    const { status } = describeActiveAccount(
      {
        selectedType: 'anthropic',
        modelName: 'claude-fable-5-1',
        modelProviders: { anthropic: [organizaOneEntry] },
      },
      { ORGANIZAONE_API_KEY: 'from-shell' },
    );
    expect(status.via).toBe('environment');
    expect(status.externalEnvKey).toBe('ORGANIZAONE_API_KEY');
    expect(status.savedKey).toBe(false);
  });

  it('signs out: keys, exported copy, choice of provider and tunnel', async () => {
    store.set('organizaone', { apiKey: 'k', savedAt: '' });
    const account = describeActiveAccount(
      {
        selectedType: 'anthropic',
        modelName: 'claude-fable-5-1',
        modelProviders: {
          anthropic: [{ ...organizaOneEntry, connection: 'o1-connect' }],
        },
      },
      {},
    );
    const setValue = vi.fn();
    const settings = {
      forScope: () => ({
        originalSettings: { security: { auth: { selectedType: 'anthropic' } } },
      }),
      setValue,
    } as unknown as Parameters<typeof signOutActiveAccount>[1];
    const forgetTunnel = vi.fn(async () => undefined);
    await signOutActiveAccount(account, settings, forgetTunnel);
    expect(logoutProviderMock).toHaveBeenCalledWith('organizaone', settings);
    expect(withdrawn).toEqual(['ORGANIZAONE_API_KEY']);
    expect(setValue).toHaveBeenCalledWith(
      expect.anything(),
      'security.auth.selectedType',
      undefined,
    );
    expect(forgetTunnel).toHaveBeenCalledTimes(1);
  });
});
