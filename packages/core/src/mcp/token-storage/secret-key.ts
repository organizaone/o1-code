/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import * as crypto from 'node:crypto';
import { createDebugLogger } from '../../utils/debugLogger.js';
import {
  FORCE_FILE_STORAGE_ENV_VAR,
  isFileStorageForced,
  openOsKeyring,
  type OsKeyring,
} from './os-keyring.js';

const debugLogger = createDebugLogger('SECRET_KEY');

export const SECRET_KEY_FILE_NAME = 'secret-key-v1.json';

const KEY_FILE_VERSION = 1;
const KEY_BYTES = 32;
const CHECK_LABEL = 'o1-code-secret-key-check';
const KEYRING_STORE = 'os-keyring';

/** `o1s2:<key id>:<iv>:<auth tag>:<ciphertext>`. */
export const SEALED_PREFIX = 'o1s2';
const AUTH_TAG_BYTES = 16;

/**
 * The key that seals the encrypted files of the o1-code home. It is random.
 * Where the system has a credential store (the macOS keychain, the Windows
 * Credential Manager, the Linux Secret Service) the key lives there and the
 * home keeps only a record naming it, so a copy of the home opens nothing.
 * Without one, or with `O1CODE_FORCE_FILE_STORAGE=true`, the key stays in the
 * home and follows it wherever it goes, as a roaming profile needs; setting
 * the variable after the key has moved brings it back to the home.
 */
export interface SecretKey {
  key: Buffer;
  /** Names the key inside each sealed file; derived from its check value. */
  id: string;
  filePath: string;
}

interface SecretKeyFile {
  version: number;
  key: string;
  check: string;
}

/** What the home keeps once the key has moved to the system's store. */
interface KeyringRecord {
  version: number;
  store: typeof KEYRING_STORE;
  account: string;
  check: string;
}

/** The key file exists but does not pass its own check: edited, truncated or damaged. */
export class DamagedSecretKeyError extends Error {
  readonly filePath: string;

  constructor(filePath: string, options?: { cause?: unknown }) {
    super(
      `${filePath} failed its integrity check: the secret key was modified or damaged`,
      options,
    );
    this.name = 'DamagedSecretKeyError';
    this.filePath = filePath;
  }
}

/**
 * Why a key kept in the system's store cannot be read:
 * - `keyring-unavailable`: there is no store to use here (another machine,
 *   a session without one, or file storage forced);
 * - `keyring-missing`: the store answers but has no such key;
 * - `keyring-failed`: the store refused, for example a locked keychain;
 * - `keyring-mismatch`: the store gives a key the record does not name, so
 *   the item in the store was changed.
 */
export type UnreachableSecretKeyReason =
  | 'keyring-unavailable'
  | 'keyring-missing'
  | 'keyring-failed'
  | 'keyring-mismatch';

function describeUnreachable(
  filePath: string,
  reason: UnreachableSecretKeyReason,
  cause: unknown,
): string {
  switch (reason) {
    case 'keyring-unavailable':
      return isFileStorageForced()
        ? `The secret key named in ${filePath} is in the system keychain, which cannot be reached in this session to move it back while ${FORCE_FILE_STORAGE_ENV_VAR}=true is set`
        : `The secret key named in ${filePath} is in the system keychain, which cannot be reached in this session`;
    case 'keyring-mismatch':
      return `The system keychain gives a secret key that ${filePath} does not name: the keychain item was changed`;
    case 'keyring-missing':
      return `The system keychain has no secret key for ${filePath}: it was deleted, or this o1-code home was copied from another machine`;
    case 'keyring-failed':
    default:
      return `The secret key named in ${filePath} could not be read from the system keychain (${cause instanceof Error ? cause.message : String(cause)}). Unlock the keychain and try again`;
  }
}

/** The key lives in the system's store, and the store cannot give it now. */
export class UnreachableSecretKeyError extends Error {
  readonly filePath: string;
  readonly reason: UnreachableSecretKeyReason;

  constructor(
    filePath: string,
    reason: UnreachableSecretKeyReason,
    options?: { cause?: unknown },
  ) {
    super(describeUnreachable(filePath, reason, options?.cause), options);
    this.name = 'UnreachableSecretKeyError';
    this.filePath = filePath;
    this.reason = reason;
  }
}

function checkValue(key: Buffer): string {
  return crypto.createHmac('sha256', key).update(CHECK_LABEL).digest('hex');
}

function keyId(check: string): string {
  return check.slice(0, 16);
}

function sameText(a: string, b: string): boolean {
  return (
    a.length === b.length &&
    crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}

function serialize(key: Buffer): string {
  const file: SecretKeyFile = {
    version: KEY_FILE_VERSION,
    key: key.toString('base64'),
    check: checkValue(key),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

function serializeRecord(record: KeyringRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`;
}

/** A key read from its base64 form, checked against `check`. */
function toSecretKey(
  filePath: string,
  encoded: string,
  check: string,
): SecretKey {
  const key = Buffer.from(encoded, 'base64');
  const actual = checkValue(key);
  if (key.length !== KEY_BYTES || !sameText(check, actual)) {
    throw new DamagedSecretKeyError(filePath);
  }
  return { key, id: keyId(actual), filePath };
}

type ParsedKeyFile =
  | { kind: 'key'; key: SecretKey }
  | { kind: 'keyring'; record: KeyringRecord };

function parse(filePath: string, data: string): ParsedKeyFile {
  let file: Partial<SecretKeyFile & KeyringRecord>;
  try {
    file = JSON.parse(data) as Partial<SecretKeyFile & KeyringRecord>;
  } catch (error) {
    throw new DamagedSecretKeyError(filePath, { cause: error });
  }
  if (
    file === null ||
    typeof file !== 'object' ||
    file.version !== KEY_FILE_VERSION ||
    typeof file.check !== 'string'
  ) {
    throw new DamagedSecretKeyError(filePath);
  }
  if (file.store === KEYRING_STORE) {
    if (typeof file.account !== 'string' || !file.account) {
      throw new DamagedSecretKeyError(filePath);
    }
    return {
      kind: 'keyring',
      record: {
        version: KEY_FILE_VERSION,
        store: KEYRING_STORE,
        account: file.account,
        check: file.check,
      },
    };
  }
  if (typeof file.key !== 'string') {
    throw new DamagedSecretKeyError(filePath);
  }
  return { kind: 'key', key: toSecretKey(filePath, file.key, file.check) };
}

function readFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function tempPath(filePath: string): string {
  return path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`,
  );
}

/**
 * Publishes a new key only if no other process published one first: the
 * content is written whole to a private temporary file, then hard-linked
 * into place, which fails if the name exists. Two processes starting at
 * once therefore agree on a single key.
 */
function create(filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const content = serialize(crypto.randomBytes(KEY_BYTES));
  const tmp = tempPath(filePath);
  fs.writeFileSync(tmp, content, { mode: 0o600, flag: 'wx' });
  try {
    fs.linkSync(tmp, filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EEXIST') {
      // A file system without hard links: an exclusive create still keeps a
      // second process from replacing a key already in place.
      try {
        fs.writeFileSync(filePath, content, { mode: 0o600, flag: 'wx' });
      } catch (fallbackError) {
        if ((fallbackError as NodeJS.ErrnoException).code !== 'EEXIST') {
          throw fallbackError;
        }
      }
    }
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // Already gone.
    }
  }
}

function keyringAccount(key: SecretKey): string {
  return `secret-key-${key.id}`;
}

/**
 * Moves a key from the home to the system's store: the store is written and
 * read back first, and only then is the key file replaced by the record that
 * names it. Every process moving the same key writes the same item, so two
 * of them at once agree. A failure leaves the key file as it was.
 */
function moveToKeyring(
  filePath: string,
  key: SecretKey,
  keyring: OsKeyring,
): void {
  const record: KeyringRecord = {
    version: KEY_FILE_VERSION,
    store: KEYRING_STORE,
    account: keyringAccount(key),
    check: checkValue(key.key),
  };
  try {
    keyring.set(record.account, key.key.toString('base64'));
    const tmp = tempPath(filePath);
    fs.writeFileSync(tmp, serializeRecord(record), { mode: 0o600, flag: 'wx' });
    try {
      fs.renameSync(tmp, filePath);
    } catch (error) {
      fs.rmSync(tmp, { force: true });
      throw error;
    }
  } catch (error) {
    debugLogger.debug(
      `The secret key stays in ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Puts a key read from the system's store back in the home, replacing the
 * record, for a home that must travel with its key (`O1CODE_FORCE_FILE_STORAGE`
 * set after the key had moved). The store item is left in place. A failure
 * leaves the record, and the key is still read from the store.
 */
function moveToFile(filePath: string, key: SecretKey): void {
  const tmp = tempPath(filePath);
  try {
    fs.writeFileSync(tmp, serialize(key.key), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, filePath);
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    debugLogger.warn(
      `The secret key stays in the system keychain: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function readFromKeyring(filePath: string, record: KeyringRecord): SecretKey {
  // Forced file storage still reads the store once, to bring the key back.
  const keyring = openOsKeyring({ ignoreForcedFileStorage: true });
  if (!keyring) {
    throw new UnreachableSecretKeyError(filePath, 'keyring-unavailable');
  }
  let encoded: string | null;
  try {
    encoded = keyring.get(record.account);
  } catch (error) {
    throw new UnreachableSecretKeyError(filePath, 'keyring-failed', {
      cause: error,
    });
  }
  if (encoded === null) {
    throw new UnreachableSecretKeyError(filePath, 'keyring-missing');
  }
  let key: SecretKey;
  try {
    key = toSecretKey(filePath, encoded, record.check);
  } catch (error) {
    throw new UnreachableSecretKeyError(filePath, 'keyring-mismatch', {
      cause: error,
    });
  }
  if (isFileStorageForced()) moveToFile(filePath, key);
  return key;
}

// One read per process and key file; a failure is not kept, so a key file
// set aside by the user is created again on the next attempt.
const cache = new Map<string, SecretKey>();

/**
 * The key of the home in `configDir`, created when `create` is set and none
 * exists. A key still kept in the home moves to the system's store when one
 * is there. Throws `DamagedSecretKeyError` or `UnreachableSecretKeyError`
 * rather than replacing a key it cannot read.
 */
export function loadSecretKeySync(
  configDir: string,
  options: { create: boolean },
): SecretKey | null {
  const filePath = path.join(configDir, SECRET_KEY_FILE_NAME);
  const cached = cache.get(filePath);
  if (cached) return cached;
  let data = readFile(filePath);
  if (data === null) {
    if (!options.create) return null;
    create(filePath);
    data = readFile(filePath);
    if (data === null) throw new DamagedSecretKeyError(filePath);
  }
  const parsed = parse(filePath, data);
  let key: SecretKey;
  if (parsed.kind === 'keyring') {
    key = readFromKeyring(filePath, parsed.record);
  } else {
    key = parsed.key;
    const keyring = openOsKeyring();
    if (keyring) moveToKeyring(filePath, key, keyring);
  }
  cache.set(filePath, key);
  return key;
}

export async function loadSecretKey(
  configDir: string,
  options: { create: boolean },
): Promise<SecretKey | null> {
  return loadSecretKeySync(configDir, options);
}

/** Test seam: drops the keys read by this process. */
export function clearSecretKeyCache(): void {
  cache.clear();
}

/**
 * Seals `text` under `secretKey`, bound to `associatedData` (a name for the
 * place it is written to, so a sealed value moved elsewhere fails to open).
 */
export function sealText(
  secretKey: SecretKey,
  text: string,
  associatedData: Buffer,
): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey.key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  cipher.setAAD(associatedData);
  const encrypted = cipher.update(text, 'utf8', 'hex') + cipher.final('hex');
  return [
    SEALED_PREFIX,
    secretKey.id,
    iv.toString('hex'),
    cipher.getAuthTag().toString('hex'),
    encrypted,
  ].join(':');
}

/**
 * Opens the `[iv, auth tag, ciphertext]` parts of a sealed value. Throws when
 * the key is wrong or the value or its associated data was changed.
 */
export function openSealedParts(
  key: Buffer,
  [iv, authTag, encrypted]: string[],
  associatedData: Buffer | null,
): string {
  // A fixed tag length: GCM would otherwise accept a truncated tag, which
  // weakens the integrity check to as little as 32 bits.
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(iv, 'hex'),
    { authTagLength: AUTH_TAG_BYTES },
  );
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));
  if (associatedData) decipher.setAAD(associatedData);
  return decipher.update(encrypted, 'hex', 'utf8') + decipher.final('utf8');
}

/**
 * The key earlier versions derived from the host name and the user. It only
 * opens files sealed on this very host, and is kept to migrate them.
 */
export function legacySecretKey(): Buffer {
  const salt = `${os.hostname()}-${os.userInfo().username}-o1-code`;
  return crypto.scryptSync('o1-code-oauth', salt, 32);
}
