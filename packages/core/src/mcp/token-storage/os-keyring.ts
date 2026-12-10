/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The operating system's credential store, reached synchronously: the macOS
 * login keychain through `/usr/bin/security`, and the Windows Credential
 * Manager or the Linux Secret Service through `@napi-rs/keyring`.
 *
 * On macOS the items are written by `security` itself, so the keychain trusts
 * that Apple-signed tool and not the Node binary: updating Node does not make
 * the keychain ask for the user's password again.
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BRAND } from '../../generated/brand.js';
import { createDebugLogger } from '../../utils/debugLogger.js';

const debugLogger = createDebugLogger('OS_KEYRING');

export const FORCE_FILE_STORAGE_ENV_VAR = 'O1CODE_FORCE_FILE_STORAGE';

export type OsKeyringKind =
  | 'macos-keychain'
  | 'windows-credential-manager'
  | 'linux-secret-service';

export interface OsKeyring {
  readonly kind: OsKeyringKind;
  /** The value saved under `account`, or null when there is none. */
  get(account: string): string | null;
  /** Saves `value` under `account` and reads it back; throws on any failure. */
  set(account: string, value: string): void;
  /** Deletes the item; false when there was none. */
  remove(account: string): boolean;
}

export class OsKeyringError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'OsKeyringError';
  }
}

const SERVICE = BRAND.productName;
// Names go on a `security -i` command line, so they are kept to plain tokens.
const ACCOUNT = /^[A-Za-z0-9._-]{1,128}$/;
const SECURITY = '/usr/bin/security';
const SECURITY_TIMEOUT_MS = 10_000;
// errSecItemNotFound, as `security` reports it in its exit status.
const SECURITY_NOT_FOUND = 44;

function assertAccount(account: string): void {
  if (!ACCOUNT.test(account)) {
    throw new OsKeyringError(`Invalid keyring account name "${account}"`);
  }
}

function securityFailure(
  action: string,
  result: ReturnType<typeof spawnSync>,
): OsKeyringError {
  const detail =
    result.error?.message ||
    String(result.stderr ?? '').trim() ||
    `exit status ${result.status}`;
  return new OsKeyringError(
    `The macOS keychain could not ${action}: ${detail}`,
  );
}

function runSecurity(args: string[], input?: string) {
  return spawnSync(SECURITY, args, {
    input,
    encoding: 'utf8',
    timeout: SECURITY_TIMEOUT_MS,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function macosKeychain(): OsKeyring {
  const get = (account: string): string | null => {
    assertAccount(account);
    const result = runSecurity([
      'find-generic-password',
      '-s',
      SERVICE,
      '-a',
      account,
      '-w',
    ]);
    if (result.status === SECURITY_NOT_FOUND) return null;
    if (result.status !== 0) throw securityFailure('read an item', result);
    return String(result.stdout).replace(/\r?\n$/, '');
  };
  return {
    kind: 'macos-keychain',
    get,
    set(account, value) {
      assertAccount(account);
      // The command goes through stdin, never argv, so the value does not
      // show up in the process list; hex needs no quoting.
      const hex = Buffer.from(value, 'utf8').toString('hex');
      const result = runSecurity(
        ['-i'],
        `add-generic-password -U -s ${SERVICE} -a ${account} -X ${hex}\n`,
      );
      if (result.status !== 0) throw securityFailure('save an item', result);
      // `security -i` exits 0 even when the command inside it failed, and
      // then says why on stderr.
      if (get(account) !== value) {
        const detail = String(result.stderr ?? '').trim();
        throw new OsKeyringError(
          `The macOS keychain could not save an item: ${detail || 'it reads back differently'}`,
        );
      }
    },
    remove(account) {
      assertAccount(account);
      const result = runSecurity([
        'delete-generic-password',
        '-s',
        SERVICE,
        '-a',
        account,
      ]);
      if (result.status === SECURITY_NOT_FOUND) return false;
      if (result.status !== 0) throw securityFailure('delete an item', result);
      return true;
    },
  };
}

interface NapiEntry {
  getPassword(): string | null;
  setPassword(password: string): void;
  deleteCredential(): boolean;
}

interface NapiKeyring {
  Entry: new (
    service: string,
    account: string,
    options?: { linux?: { store?: 'secret-service' | 'keyutils' } },
  ) => NapiEntry;
}

function loadNapiKeyring(): NapiKeyring | null {
  try {
    const moduleName = '@napi-rs/keyring';
    return createRequire(import.meta.url)(moduleName) as NapiKeyring;
  } catch (error) {
    debugLogger.debug(`The keyring module is not available: ${error}`);
    return null;
  }
}

function napiKeyring(
  module: NapiKeyring,
  kind: Exclude<OsKeyringKind, 'macos-keychain'>,
): OsKeyring {
  const entry = (account: string): NapiEntry => {
    assertAccount(account);
    // The kernel keyring would be lost on reboot: Linux requires the
    // Secret Service or nothing.
    return kind === 'linux-secret-service'
      ? new module.Entry(SERVICE, account, {
          linux: { store: 'secret-service' },
        })
      : new module.Entry(SERVICE, account);
  };
  const wrap = <T>(action: string, run: () => T): T => {
    try {
      return run();
    } catch (error) {
      if (error instanceof OsKeyringError) throw error;
      throw new OsKeyringError(
        `The system keyring could not ${action}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  };
  const get = (account: string) =>
    wrap('read an item', () => entry(account).getPassword() ?? null);
  return {
    kind,
    get,
    set(account, value) {
      wrap('save an item', () => entry(account).setPassword(value));
      if (get(account) !== value) {
        throw new OsKeyringError(
          'The system keyring could not save an item: it reads back differently',
        );
      }
    },
    remove: (account) =>
      wrap('delete an item', () => entry(account).deleteCredential()),
  };
}

export function isFileStorageForced(): boolean {
  return process.env[FORCE_FILE_STORAGE_ENV_VAR] === 'true';
}

/** The real detection, without the guard that keeps tests off the system store. */
export function detectOsKeyring(
  options: { ignoreForcedFileStorage?: boolean } = {},
): OsKeyring | null {
  if (!options.ignoreForcedFileStorage && isFileStorageForced()) return null;
  if (process.platform === 'darwin') {
    return existsSync(SECURITY) ? macosKeychain() : null;
  }
  if (process.platform !== 'win32' && process.platform !== 'linux') {
    return null;
  }
  const module = loadNapiKeyring();
  if (!module) return null;
  return napiKeyring(
    module,
    process.platform === 'win32'
      ? 'windows-credential-manager'
      : 'linux-secret-service',
  );
}

let override: OsKeyring | null | undefined;

/**
 * The credential store of this system, or null when there is none to use:
 * `O1CODE_FORCE_FILE_STORAGE=true` (unless `ignoreForcedFileStorage`, which
 * only reading a key back out of the store uses), an unsupported platform,
 * or the native module missing. Whether the store answers is only known when it is used.
 * Tests never reach the real store unless they install one.
 */
export function openOsKeyring(
  options: { ignoreForcedFileStorage?: boolean } = {},
): OsKeyring | null {
  if (!options.ignoreForcedFileStorage && isFileStorageForced()) return null;
  if (override !== undefined) return override;
  if (process.env['VITEST']) return null;
  return detectOsKeyring(options);
}

/** Test seam: `undefined` restores the real detection. */
export function setOsKeyringForTesting(keyring: OsKeyring | null | undefined) {
  override = keyring;
}
