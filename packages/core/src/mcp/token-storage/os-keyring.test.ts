/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { detectOsKeyring, openOsKeyring } from './os-keyring.js';

vi.mock('node:child_process', () => ({ spawnSync: vi.fn() }));
vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  existsSync: vi.fn(() => true),
}));
vi.mock('node:module', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:module')>()),
  createRequire: vi.fn(),
}));

const originalPlatform = process.platform;

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform });
}

function spawnResult(status: number, stdout = '', stderr = '') {
  return { status, stdout, stderr, pid: 1, output: [], signal: null };
}

describe('os keyring', () => {
  beforeEach(() => {
    vi.mocked(spawnSync).mockReset();
    vi.mocked(createRequire).mockReset();
    vi.mocked(existsSync).mockReturnValue(true);
  });

  afterEach(() => {
    setPlatform(originalPlatform);
    vi.unstubAllEnvs();
  });

  it('never reaches the system store from a test', () => {
    expect(openOsKeyring()).toBeNull();
  });

  it('is not used while file storage is forced', () => {
    setPlatform('darwin');
    vi.stubEnv('O1CODE_FORCE_FILE_STORAGE', 'true');

    expect(detectOsKeyring()).toBeNull();
    expect(openOsKeyring()).toBeNull();
    // Reading a key back out of the store, to return it to the home.
    expect(detectOsKeyring({ ignoreForcedFileStorage: true })?.kind).toBe(
      'macos-keychain',
    );
  });

  describe('macOS keychain', () => {
    beforeEach(() => setPlatform('darwin'));

    it('reads an item, and reads a missing one as null', () => {
      vi.mocked(spawnSync)
        .mockReturnValueOnce(spawnResult(0, 'c2VjcmV0\n') as never)
        .mockReturnValueOnce(spawnResult(44) as never);
      const keychain = detectOsKeyring()!;

      expect(keychain.kind).toBe('macos-keychain');
      expect(keychain.get('secret-key-abc')).toBe('c2VjcmV0');
      expect(keychain.get('secret-key-abc')).toBeNull();
      expect(vi.mocked(spawnSync).mock.calls[0][1]).toEqual([
        'find-generic-password',
        '-s',
        'o1-code',
        '-a',
        'secret-key-abc',
        '-w',
      ]);
    });

    it('writes the value through stdin, never on the command line', () => {
      vi.mocked(spawnSync)
        .mockReturnValueOnce(spawnResult(0) as never)
        .mockReturnValueOnce(spawnResult(0, 'top-secret\n') as never);

      detectOsKeyring()!.set('secret-key-abc', 'top-secret');

      const [command, args, options] = vi.mocked(spawnSync).mock.calls[0];
      expect(command).toBe('/usr/bin/security');
      expect(args).toEqual(['-i']);
      expect(JSON.stringify(args)).not.toContain('top-secret');
      const input = (options as { input: string }).input;
      expect(input).not.toContain('top-secret');
      expect(input).toBe(
        `add-generic-password -U -s o1-code -a secret-key-abc -X ${Buffer.from('top-secret').toString('hex')}\n`,
      );
    });

    it('fails a write the keychain did not keep, since security -i exits 0 anyway', () => {
      vi.mocked(spawnSync)
        .mockReturnValueOnce(spawnResult(0) as never)
        .mockReturnValueOnce(spawnResult(44) as never);

      expect(() => detectOsKeyring()!.set('secret-key-abc', 'v')).toThrow(
        /could not save/,
      );
    });

    it('reports a locked keychain instead of a missing item', () => {
      vi.mocked(spawnSync).mockReturnValueOnce(
        spawnResult(36, '', 'User interaction is not allowed.') as never,
      );

      expect(() => detectOsKeyring()!.get('secret-key-abc')).toThrow(
        /User interaction is not allowed/,
      );
    });

    it('refuses account names that could break the command line', () => {
      expect(() => detectOsKeyring()!.set('a b\nrm', 'v')).toThrow(
        /Invalid keyring account/,
      );
      expect(spawnSync).not.toHaveBeenCalled();
    });

    it('is absent without the security tool', () => {
      vi.mocked(existsSync).mockReturnValue(false);

      expect(detectOsKeyring()).toBeNull();
    });
  });

  describe('native keyring', () => {
    const entries: Array<{
      service: string;
      account: string;
      options: unknown;
    }> = [];
    const stored = new Map<string, string>();
    class FakeEntry {
      constructor(
        readonly service: string,
        readonly account: string,
        options?: unknown,
      ) {
        entries.push({ service, account, options });
      }
      getPassword() {
        return stored.get(this.account) ?? null;
      }
      setPassword(password: string) {
        stored.set(this.account, password);
      }
      deleteCredential() {
        return stored.delete(this.account);
      }
    }

    beforeEach(() => {
      entries.length = 0;
      stored.clear();
      vi.mocked(createRequire).mockReturnValue(
        vi.fn(() => ({ Entry: FakeEntry })) as never,
      );
    });

    it('uses only the Secret Service on Linux, which survives a reboot', () => {
      setPlatform('linux');
      const keyring = detectOsKeyring()!;

      keyring.set('secret-key-abc', 'v');

      expect(keyring.kind).toBe('linux-secret-service');
      expect(keyring.get('secret-key-abc')).toBe('v');
      expect(entries[0]).toEqual({
        service: 'o1-code',
        account: 'secret-key-abc',
        options: { linux: { store: 'secret-service' } },
      });
      expect(keyring.remove('secret-key-abc')).toBe(true);
      expect(keyring.remove('secret-key-abc')).toBe(false);
    });

    it('uses the Credential Manager on Windows', () => {
      setPlatform('win32');
      const keyring = detectOsKeyring()!;

      keyring.set('secret-key-abc', 'v');

      expect(keyring.kind).toBe('windows-credential-manager');
      expect(entries[0]?.options).toBeUndefined();
    });

    it('wraps a store failure in its own error', () => {
      setPlatform('linux');
      vi.mocked(createRequire).mockReturnValue(
        vi.fn(() => ({
          Entry: class {
            getPassword(): string {
              throw new Error('no Secret Service on the bus');
            }
          },
        })) as never,
      );

      expect(() => detectOsKeyring()!.get('secret-key-abc')).toThrow(
        expect.objectContaining({
          name: 'OsKeyringError',
          message: expect.stringContaining('no Secret Service on the bus'),
        }),
      );
    });

    it('is absent when the native module is not installed', () => {
      setPlatform('linux');
      vi.mocked(createRequire).mockReturnValue(
        vi.fn(() => {
          throw new Error("Cannot find module '@napi-rs/keyring'");
        }) as never,
      );

      expect(detectOsKeyring()).toBeNull();
    });
  });
});
