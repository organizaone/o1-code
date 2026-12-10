/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearSecretKeyCache,
  loadSecretKeySync,
} from '@organizaone/o1-code-core/mcp/token-storage/secret-key.js';
import { setOsKeyringForTesting } from '@organizaone/o1-code-core/mcp/token-storage/os-keyring.js';
import { secretKeyStartupWarnings } from './secret-key-warning.js';

describe('secretKeyStartupWarnings', () => {
  let dir: string;

  beforeEach(() => {
    clearSecretKeyCache();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'o1-secret-warning-'));
  });

  afterEach(() => {
    setOsKeyringForTesting(undefined);
    clearSecretKeyCache();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('says nothing when there is no key yet, and creates none', () => {
    expect(secretKeyStartupWarnings(dir)).toEqual([]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('says nothing when the key opens', () => {
    loadSecretKeySync(dir, { create: true });
    clearSecretKeyCache();

    expect(secretKeyStartupWarnings(dir)).toEqual([]);
  });

  it('warns when the key is in a keychain this session cannot reach', () => {
    const items = new Map<string, string>();
    setOsKeyringForTesting({
      kind: 'macos-keychain',
      get: (account) => items.get(account) ?? null,
      set: (account, value) => void items.set(account, value),
      remove: (account) => items.delete(account),
    });
    loadSecretKeySync(dir, { create: true });
    clearSecretKeyCache();
    setOsKeyringForTesting(null);

    const [warning] = secretKeyStartupWarnings(dir);
    expect(warning).toMatch(/^⚠ Saved keys and tokens cannot be decrypted\./);
    expect(warning).toContain('cannot be reached in this session');
  });

  it('warns, without failing, when the key file cannot be read at all', () => {
    fs.mkdirSync(path.join(dir, 'secret-key-v1.json'));

    expect(secretKeyStartupWarnings(dir)).toEqual([
      expect.stringContaining('The secret key could not be read'),
    ]);
  });

  it('warns when the key file was damaged', () => {
    fs.writeFileSync(path.join(dir, 'secret-key-v1.json'), 'not a key');

    expect(secretKeyStartupWarnings(dir)).toEqual([
      expect.stringContaining('failed its integrity check'),
    ]);
  });
});
