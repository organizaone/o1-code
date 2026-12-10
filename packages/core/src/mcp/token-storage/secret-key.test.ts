/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  DamagedSecretKeyError,
  SECRET_KEY_FILE_NAME,
  UnreachableSecretKeyError,
  clearSecretKeyCache,
  loadSecretKey,
  loadSecretKeySync,
} from './secret-key.js';
import { setOsKeyringForTesting, type OsKeyring } from './os-keyring.js';

function memoryKeyring(): OsKeyring & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    kind: 'macos-keychain',
    items,
    get: (account) => items.get(account) ?? null,
    set: (account, value) => {
      items.set(account, value);
    },
    remove: (account) => items.delete(account),
  };
}

describe('secret key', () => {
  let dir: string;
  let keyPath: string;

  beforeEach(async () => {
    clearSecretKeyCache();
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-secret-key-'));
    keyPath = path.join(dir, SECRET_KEY_FILE_NAME);
  });

  afterEach(async () => {
    clearSecretKeyCache();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('creates nothing when only reading', async () => {
    await expect(loadSecretKey(dir, { create: false })).resolves.toBeNull();
    await expect(fs.readdir(dir)).resolves.toEqual([]);
  });

  it('creates a random key once and reads the same key back', async () => {
    const created = await loadSecretKey(dir, { create: true });
    expect(created?.key).toHaveLength(32);
    expect(created?.filePath).toBe(keyPath);
    // Only the key file remains: the temporary file was removed.
    await expect(fs.readdir(dir)).resolves.toEqual([SECRET_KEY_FILE_NAME]);

    clearSecretKeyCache();
    const reread = await loadSecretKey(dir, { create: false });
    expect(reread?.key.equals(created!.key)).toBe(true);
    expect(reread?.id).toBe(created?.id);
  });

  it('does not depend on the host: the same file opens wherever the home is', async () => {
    const created = await loadSecretKey(dir, { create: true });
    const copy = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-secret-key-'));
    try {
      await fs.copyFile(keyPath, path.join(copy, SECRET_KEY_FILE_NAME));
      clearSecretKeyCache();
      const moved = await loadSecretKey(copy, { create: false });
      expect(moved?.key.equals(created!.key)).toBe(true);
    } finally {
      await fs.rm(copy, { recursive: true, force: true });
    }
  });

  it('agrees on one key when processes create it at the same time', async () => {
    const keys = await Promise.all(
      Array.from({ length: 8 }, async () => {
        // Each call stands for a separate process: nothing is shared in memory.
        clearSecretKeyCache();
        return loadSecretKey(dir, { create: true });
      }),
    );
    const ids = new Set(keys.map((key) => key?.id));
    expect(ids.size).toBe(1);
    await expect(fs.readdir(dir)).resolves.toEqual([SECRET_KEY_FILE_NAME]);
  });

  it('rejects a key file whose key was changed without its check value', async () => {
    await loadSecretKey(dir, { create: true });
    const file = JSON.parse(await fs.readFile(keyPath, 'utf-8')) as {
      key: string;
    };
    const tampered = Buffer.from(file.key, 'base64');
    tampered[0] ^= 0xff;
    file.key = tampered.toString('base64');
    await fs.writeFile(keyPath, JSON.stringify(file));
    clearSecretKeyCache();

    const read = loadSecretKey(dir, { create: true });
    await expect(read).rejects.toBeInstanceOf(DamagedSecretKeyError);
    await expect(read).rejects.toMatchObject({ filePath: keyPath });
  });

  it('rejects a truncated key file instead of replacing it', async () => {
    await loadSecretKey(dir, { create: true });
    const original = await fs.readFile(keyPath, 'utf-8');
    await fs.writeFile(keyPath, original.slice(0, 20));
    clearSecretKeyCache();

    await expect(loadSecretKey(dir, { create: true })).rejects.toBeInstanceOf(
      DamagedSecretKeyError,
    );
    await expect(fs.readFile(keyPath, 'utf-8')).resolves.toBe(
      original.slice(0, 20),
    );
  });

  it('creates a new key after a damaged one was set aside', async () => {
    await fs.writeFile(keyPath, 'not a key');
    await expect(loadSecretKey(dir, { create: true })).rejects.toBeInstanceOf(
      DamagedSecretKeyError,
    );
    await fs.rename(keyPath, `${keyPath}.bak`);
    await expect(loadSecretKey(dir, { create: true })).resolves.not.toBeNull();
  });

  describe('with a system keyring', () => {
    let keyring: ReturnType<typeof memoryKeyring>;

    beforeEach(() => {
      keyring = memoryKeyring();
      setOsKeyringForTesting(keyring);
    });

    afterEach(() => {
      setOsKeyringForTesting(undefined);
      vi.unstubAllEnvs();
    });

    const readRecord = async () =>
      JSON.parse(await fs.readFile(keyPath, 'utf-8')) as Record<
        string,
        unknown
      >;

    it('keeps a new key in the keyring and only its name in the home', async () => {
      const created = await loadSecretKey(dir, { create: true });

      const record = await readRecord();
      expect(record).toEqual({
        version: 1,
        store: 'os-keyring',
        account: `secret-key-${created!.id}`,
        check: expect.any(String),
      });
      expect(JSON.stringify(record)).not.toContain(
        created!.key.toString('base64'),
      );
      expect(keyring.items.get(`secret-key-${created!.id}`)).toBe(
        created!.key.toString('base64'),
      );
      await expect(fs.readdir(dir)).resolves.toEqual([SECRET_KEY_FILE_NAME]);

      clearSecretKeyCache();
      const reread = await loadSecretKey(dir, { create: false });
      expect(reread?.key.equals(created!.key)).toBe(true);
    });

    it('moves a key an earlier version kept in the home', async () => {
      setOsKeyringForTesting(null);
      const created = await loadSecretKey(dir, { create: true });
      expect((await readRecord())['key']).toBe(created!.key.toString('base64'));

      setOsKeyringForTesting(keyring);
      clearSecretKeyCache();
      const moved = await loadSecretKey(dir, { create: false });

      expect(moved?.key.equals(created!.key)).toBe(true);
      expect((await readRecord())['store']).toBe('os-keyring');
      expect(keyring.items.size).toBe(1);
    });

    it('leaves the key in the home when the keyring refuses it', async () => {
      keyring.set = () => {
        throw new Error('User interaction is not allowed');
      };

      const created = await loadSecretKey(dir, { create: true });

      expect((await readRecord())['key']).toBe(created!.key.toString('base64'));
      clearSecretKeyCache();
      const reread = await loadSecretKey(dir, { create: false });
      expect(reread?.key.equals(created!.key)).toBe(true);
    });

    it('never replaces a key it cannot reach: no keyring in this session', async () => {
      await loadSecretKey(dir, { create: true });
      const before = await fs.readFile(keyPath, 'utf-8');
      setOsKeyringForTesting(null);
      clearSecretKeyCache();

      expect(() => loadSecretKeySync(dir, { create: true })).toThrow(
        expect.objectContaining({
          name: 'UnreachableSecretKeyError',
          reason: 'keyring-unavailable',
        }),
      );
      await expect(fs.readFile(keyPath, 'utf-8')).resolves.toBe(before);
    });

    it('says when the keyring no longer has the key', async () => {
      await loadSecretKey(dir, { create: true });
      keyring.items.clear();
      clearSecretKeyCache();

      const read = loadSecretKey(dir, { create: true });
      await expect(read).rejects.toBeInstanceOf(UnreachableSecretKeyError);
      await expect(read).rejects.toMatchObject({ reason: 'keyring-missing' });
    });

    it('says when the keyring refuses to answer, as a locked keychain does', async () => {
      await loadSecretKey(dir, { create: true });
      keyring.get = () => {
        throw new Error('The keychain is locked');
      };
      clearSecretKeyCache();

      expect(() => loadSecretKeySync(dir, { create: false })).toThrow(
        /locked\). Unlock the keychain/,
      );
    });

    it('rejects a key the keyring holds that does not match its record', async () => {
      const created = await loadSecretKey(dir, { create: true });
      const tampered = Buffer.from(created!.key);
      tampered[0] ^= 0xff;
      keyring.items.set(
        `secret-key-${created!.id}`,
        tampered.toString('base64'),
      );
      clearSecretKeyCache();

      expect(() => loadSecretKeySync(dir, { create: false })).toThrow(
        /keychain item was changed/,
      );
    });

    it('brings the key back to the home when file storage is forced later', async () => {
      const created = await loadSecretKey(dir, { create: true });
      clearSecretKeyCache();
      vi.stubEnv('O1CODE_FORCE_FILE_STORAGE', 'true');

      const read = loadSecretKeySync(dir, { create: false });

      expect(read!.key.equals(created!.key)).toBe(true);
      const file = JSON.parse(
        await fs.readFile(path.join(dir, SECRET_KEY_FILE_NAME), 'utf8'),
      ) as { key?: string; store?: string };
      expect(file.store).toBeUndefined();
      expect(Buffer.from(file.key!, 'base64').equals(created!.key)).toBe(true);

      keyring.items.clear();
      clearSecretKeyCache();
      const again = loadSecretKeySync(dir, { create: false });
      expect(again!.key.equals(created!.key)).toBe(true);
    });

    it('does not move a key into the keyring while file storage is forced', async () => {
      vi.stubEnv('O1CODE_FORCE_FILE_STORAGE', 'true');
      await loadSecretKey(dir, { create: true });

      expect(keyring.items.size).toBe(0);
      expect(
        await fs.readFile(path.join(dir, SECRET_KEY_FILE_NAME), 'utf8'),
      ).toContain('"key"');
    });
  });
});
