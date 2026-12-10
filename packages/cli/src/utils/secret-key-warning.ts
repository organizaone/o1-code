/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { Storage } from '@organizaone/o1-code-core/config/storage.js';
import {
  DamagedSecretKeyError,
  UnreachableSecretKeyError,
  loadSecretKeySync,
} from '@organizaone/o1-code-core/mcp/token-storage/secret-key.js';

/**
 * The startup warning when the key that seals saved secrets cannot be read:
 * without it the saved keys read as absent and the session would only say
 * that no key is configured.
 */
export function secretKeyStartupWarnings(
  configDir: string = Storage.getGlobalO1CodeDir(),
): string[] {
  try {
    loadSecretKeySync(configDir, { create: false });
    return [];
  } catch (error) {
    // A warning, never a reason for startup to fail.
    const message =
      error instanceof UnreachableSecretKeyError ||
      error instanceof DamagedSecretKeyError
        ? error.message
        : `The secret key could not be read: ${error instanceof Error ? error.message : String(error)}`;
    return [`⚠ Saved keys and tokens cannot be decrypted. ${message}.`];
  }
}
