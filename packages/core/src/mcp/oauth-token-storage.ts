/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { Storage } from '../config/storage.js';
import { atomicWriteFile } from '../utils/atomicFileWrite.js';
import { getErrorMessage } from '../utils/errors.js';
import { createDebugLogger } from '../utils/debugLogger.js';
import type {
  OAuthToken,
  OAuthCredentials,
  TokenStorage,
} from './token-storage/types.js';
import { HybridTokenStorage } from './token-storage/hybrid-token-storage.js';
import {
  DEFAULT_SERVICE_NAME,
  FORCE_ENCRYPTED_FILE_ENV_VAR,
} from './token-storage/index.js';
import { setAsideUnreadableSecretFile } from './token-storage/file-token-storage.js';
import {
  DamagedSecretKeyError,
  SEALED_PREFIX,
  UnreachableSecretKeyError,
  loadSecretKey,
  openSealedParts,
  sealText,
} from './token-storage/secret-key.js';

const debugLogger = createDebugLogger('MCP_OAUTH');

/**
 * The token file is sealed with the secret key of the o1-code home (kept in
 * the system keychain where there is one), bound to the file's name. A file
 * an earlier version wrote in plain text is read once and sealed again.
 */
function associatedData(tokenFile: string): Buffer {
  return Buffer.from(`o1-code:${path.basename(tokenFile)}`, 'utf8');
}

/**
 * Class for managing MCP OAuth token storage and retrieval.
 */
export class MCPOAuthTokenStorage implements TokenStorage {
  private readonly hybridTokenStorage = new HybridTokenStorage(
    DEFAULT_SERVICE_NAME,
  );
  private readonly useEncryptedFile =
    process.env[FORCE_ENCRYPTED_FILE_ENV_VAR] === 'true';

  /**
   * Get the path to the token storage file.
   *
   * @returns The full path to the token storage file
   */
  private getTokenFilePath(): string {
    return Storage.getMcpOAuthTokensPath();
  }

  /**
   * Ensure the config directory exists.
   */
  private async ensureConfigDir(): Promise<void> {
    const configDir = path.dirname(this.getTokenFilePath());
    await fs.mkdir(configDir, { recursive: true });
  }

  private async secretKey(create: boolean) {
    return loadSecretKey(path.dirname(this.getTokenFilePath()), { create });
  }

  private async open(sealed: string, tokenFile: string): Promise<string> {
    const parts = sealed.trim().split(':');
    const secretKey = await this.secretKey(false);
    if (parts.length !== 5 || !secretKey || secretKey.id !== parts[1]) {
      throw new Error(`${tokenFile} was sealed with another secret key`);
    }
    return openSealedParts(
      secretKey.key,
      parts.slice(2),
      associatedData(tokenFile),
    );
  }

  /**
   * Seals and writes the token file. With `onlyIfUnchanged`, the file is
   * written only while it still holds that content, so resealing tokens read
   * in plain text never drops one another process saved in the meantime.
   */
  private async writeTokens(
    tokens: OAuthCredentials[],
    onlyIfUnchanged?: string,
  ): Promise<void> {
    const tokenFile = this.getTokenFilePath();
    const secretKey = await this.secretKey(true);
    if (!secretKey) throw new Error('The secret key could not be created');
    const sealed = sealText(
      secretKey,
      JSON.stringify(tokens, null, 2),
      associatedData(tokenFile),
    );
    if (
      onlyIfUnchanged !== undefined &&
      (await fs.readFile(tokenFile, 'utf-8')) !== onlyIfUnchanged
    ) {
      return;
    }
    await atomicWriteFile(tokenFile, sealed, {
      mode: 0o600,
      forceMode: true,
      noFollow: true,
    });
  }

  /**
   * Reads the token file. `unreadable` holds why a file that exists could
   * not be opened; its tokens then read as none.
   */
  private async readTokens(): Promise<{
    tokens: Map<string, OAuthCredentials>;
    unreadable?: unknown;
  }> {
    const tokenMap = new Map<string, OAuthCredentials>();
    const tokenFile = this.getTokenFilePath();
    let data: string;
    try {
      data = await fs.readFile(tokenFile, 'utf-8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        debugLogger.error(
          `Failed to load MCP OAuth tokens: ${getErrorMessage(error)}`,
        );
      }
      return { tokens: tokenMap };
    }

    const plainText = !data.startsWith(`${SEALED_PREFIX}:`);
    try {
      const text = plainText ? data : await this.open(data, tokenFile);
      const tokens = JSON.parse(text) as OAuthCredentials[];
      for (const credential of tokens) {
        tokenMap.set(credential.serverName, credential);
      }
    } catch (error) {
      debugLogger.error(
        `Failed to load MCP OAuth tokens: ${getErrorMessage(error)}`,
      );
      return { tokens: new Map(), unreadable: error };
    }

    if (plainText) {
      await this.writeTokens(Array.from(tokenMap.values()), data).catch(
        (error) =>
          debugLogger.warn(
            `MCP OAuth tokens stay unencrypted: ${getErrorMessage(error)}`,
          ),
      );
    }

    return { tokens: tokenMap };
  }

  /**
   * The tokens to change before a write. A file that exists but cannot be
   * opened is never overwritten: when the key itself cannot be read the
   * write fails, and otherwise (sealed with another key, or damaged) the
   * file is set aside so it stays openable where it was sealed.
   */
  private async tokensForWrite(): Promise<Map<string, OAuthCredentials>> {
    const { tokens, unreadable } = await this.readTokens();
    if (unreadable === undefined) return tokens;
    if (
      unreadable instanceof UnreachableSecretKeyError ||
      unreadable instanceof DamagedSecretKeyError
    ) {
      throw unreadable;
    }
    const backup = await setAsideUnreadableSecretFile(this.getTokenFilePath());
    debugLogger.warn(
      `MCP OAuth tokens that could not be read were moved to ${backup}: ${getErrorMessage(unreadable)}`,
    );
    return tokens;
  }

  /**
   * Load all stored MCP OAuth tokens.
   *
   * @returns A map of server names to credentials
   */
  async getAllCredentials(): Promise<Map<string, OAuthCredentials>> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.getAllCredentials();
    }
    return (await this.readTokens()).tokens;
  }

  async listServers(): Promise<string[]> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.listServers();
    }
    const tokens = await this.getAllCredentials();
    return Array.from(tokens.keys());
  }

  async setCredentials(credentials: OAuthCredentials): Promise<void> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.setCredentials(credentials);
    }
    const tokens = await this.tokensForWrite();
    tokens.set(credentials.serverName, credentials);

    try {
      await this.writeTokens(Array.from(tokens.values()));
    } catch (error) {
      debugLogger.error(
        `Failed to save MCP OAuth token: ${getErrorMessage(error)}`,
      );
      throw error;
    }
  }

  /**
   * Save a token for a specific MCP server.
   *
   * @param serverName The name of the MCP server
   * @param token The OAuth token to save
   * @param clientId Optional client ID used for this token
   * @param tokenUrl Optional token URL used for this token
   * @param mcpServerUrl Optional MCP server URL
   * @param redirectUri Optional loopback redirect URI the client was registered with
   */
  async saveToken(
    serverName: string,
    token: OAuthToken,
    clientId?: string,
    tokenUrl?: string,
    mcpServerUrl?: string,
    redirectUri?: string,
  ): Promise<void> {
    await this.ensureConfigDir();

    const credential: OAuthCredentials = {
      serverName,
      token,
      clientId,
      tokenUrl,
      mcpServerUrl,
      ...(redirectUri ? { redirectUri } : {}),
      updatedAt: Date.now(),
    };

    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.setCredentials(credential);
    }
    await this.setCredentials(credential);
  }

  /**
   * Get a token for a specific MCP server.
   *
   * @param serverName The name of the MCP server
   * @returns The stored credentials or null if not found
   */
  async getCredentials(serverName: string): Promise<OAuthCredentials | null> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.getCredentials(serverName);
    }
    const tokens = await this.getAllCredentials();
    return tokens.get(serverName) || null;
  }

  /**
   * Remove a token for a specific MCP server.
   *
   * @param serverName The name of the MCP server
   */
  async deleteCredentials(serverName: string): Promise<void> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.deleteCredentials(serverName);
    }
    const tokens = await this.tokensForWrite();

    if (tokens.delete(serverName)) {
      const tokenArray = Array.from(tokens.values());
      const tokenFile = this.getTokenFilePath();

      try {
        if (tokenArray.length === 0) {
          // Remove file if no tokens left
          await fs.unlink(tokenFile);
        } else {
          await this.writeTokens(tokenArray);
        }
      } catch (error) {
        debugLogger.error(
          `Failed to remove MCP OAuth token: ${getErrorMessage(error)}`,
        );
      }
    }
  }

  /**
   * Check if a token is expired.
   *
   * @param token The token to check
   * @returns True if the token is expired
   */
  isTokenExpired(token: OAuthToken): boolean {
    if (!token.expiresAt) {
      return false; // No expiry, assume valid
    }

    // Add a 5-minute buffer to account for clock skew
    const bufferMs = 5 * 60 * 1000;
    return Date.now() + bufferMs >= token.expiresAt;
  }

  /**
   * Clear all stored MCP OAuth tokens.
   */
  async clearAll(): Promise<void> {
    if (this.useEncryptedFile) {
      return this.hybridTokenStorage.clearAll();
    }
    try {
      const tokenFile = this.getTokenFilePath();
      await fs.unlink(tokenFile);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        debugLogger.error(
          `Failed to clear MCP OAuth tokens: ${getErrorMessage(error)}`,
        );
      }
    }
  }
}
