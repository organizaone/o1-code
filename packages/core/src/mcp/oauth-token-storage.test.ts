/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { MCPOAuthTokenStorage as MCPOAuthTokenStorageType } from './oauth-token-storage.js';
import type { OAuthCredentials, OAuthToken } from './token-storage/types.js';
import { O1CODE_DIR } from '../utils/paths.js';
import { atomicWriteFile } from '../utils/atomicFileWrite.js';
import { openSealedParts, sealText } from './token-storage/secret-key.js';

// Mock debugLogger
const mockDebugLogger = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));
vi.mock('../utils/debugLogger.js', () => ({
  createDebugLogger: vi.fn(() => mockDebugLogger),
}));

// Mock dependencies
vi.mock('node:fs', () => ({
  promises: {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    mkdir: vi.fn(),
    unlink: vi.fn(),
    rename: vi.fn(),
  },
}));

vi.mock('../utils/atomicFileWrite.js', () => ({
  atomicWriteFile: vi.fn(),
}));

vi.mock('node:path', () => ({
  basename: vi.fn(() => 'mcp-oauth-tokens.json'),
  dirname: vi.fn(),
  join: vi.fn(),
}));

const testSecretKey = vi.hoisted(() => ({
  key: Buffer.alloc(32, 7),
  id: 'test-key-id-0000',
  filePath: '/mock/home/secret-key-v1.json',
}));
const keyState = vi.hoisted(() => ({ error: undefined as unknown }));
vi.mock('./token-storage/secret-key.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./token-storage/secret-key.js')>()),
  loadSecretKey: vi.fn(async () => {
    if (keyState.error) throw keyState.error;
    return testSecretKey;
  }),
}));

vi.mock('../config/storage.js', () => ({
  Storage: {
    getMcpOAuthTokensPath: vi.fn(),
  },
}));

const mockHybridTokenStorage = {
  listServers: vi.fn(),
  setCredentials: vi.fn(),
  getCredentials: vi.fn(),
  deleteCredentials: vi.fn(),
  clearAll: vi.fn(),
  getAllCredentials: vi.fn(),
};
vi.mock('./token-storage/hybrid-token-storage.js', () => ({
  HybridTokenStorage: vi.fn(function MockConstructor() {
    return mockHybridTokenStorage;
  }),
}));

const ONE_HR_MS = 3600000;

const ASSOCIATED_DATA = Buffer.from('o1-code:mcp-oauth-tokens.json', 'utf8');

function sealed(tokens: OAuthCredentials[]): string {
  return sealText(testSecretKey, JSON.stringify(tokens), ASSOCIATED_DATA);
}

function openWritten(call: unknown[]): OAuthCredentials[] {
  const text = call[1] as string;
  expect(text.startsWith('o1s2:')).toBe(true);
  return JSON.parse(
    openSealedParts(
      testSecretKey.key,
      text.split(':').slice(2),
      ASSOCIATED_DATA,
    ),
  ) as OAuthCredentials[];
}

describe('MCPOAuthTokenStorage', () => {
  let MCPOAuthTokenStorage: typeof import('./oauth-token-storage.js').MCPOAuthTokenStorage;
  let FORCE_ENCRYPTED_FILE_ENV_VAR: string;
  let stderrWriteSpy: MockInstance<typeof process.stderr.write>;
  let tokenStorage: MCPOAuthTokenStorageType;

  async function loadStorageModule(): Promise<void> {
    vi.resetModules();
    ({ FORCE_ENCRYPTED_FILE_ENV_VAR } = await import(
      './token-storage/index.js'
    ));
    ({ MCPOAuthTokenStorage } = await import('./oauth-token-storage.js'));
  }

  const mockToken: OAuthToken = {
    accessToken: 'access_token_123',
    refreshToken: 'refresh_token_456',
    tokenType: 'Bearer',
    scope: 'read write',
    expiresAt: Date.now() + ONE_HR_MS,
  };

  const mockCredentials: OAuthCredentials = {
    serverName: 'test-server',
    token: mockToken,
    clientId: 'test-client-id',
    tokenUrl: 'https://auth.example.com/token',
    updatedAt: Date.now(),
  };

  describe('with encrypted flag false', () => {
    beforeEach(async () => {
      await loadStorageModule();
      stderrWriteSpy = vi
        .spyOn(process.stderr, 'write')
        .mockImplementation((() => true) as typeof process.stderr.write);
      vi.stubEnv(FORCE_ENCRYPTED_FILE_ENV_VAR, 'false');
      tokenStorage = new MCPOAuthTokenStorage();

      vi.clearAllMocks();
    });

    afterEach(() => {
      keyState.error = undefined;
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });

    describe('getAllCredentials', () => {
      it('should return empty map when token file does not exist', async () => {
        vi.mocked(fs.readFile).mockRejectedValue({ code: 'ENOENT' });

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.size).toBe(0);
        expect(mockDebugLogger.error).not.toHaveBeenCalled();
      });

      it('should load tokens from file successfully', async () => {
        const tokensArray = [mockCredentials];
        vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(tokensArray));

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.size).toBe(1);
        expect(tokens.get('test-server')).toEqual(mockCredentials);
        expect(fs.readFile).toHaveBeenCalledWith(
          path.join('/mock/home', O1CODE_DIR, 'mcp-oauth-tokens.json'),
          'utf-8',
        );
      });

      it('opens a sealed token file', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.get('test-server')).toEqual(mockCredentials);
        expect(atomicWriteFile).not.toHaveBeenCalled();
      });

      it('seals again a file an earlier version wrote in plain text', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(
          JSON.stringify([mockCredentials]),
        );
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.get('test-server')).toEqual(mockCredentials);
        expect(openWritten(vi.mocked(atomicWriteFile).mock.calls[0])).toEqual([
          mockCredentials,
        ]);
      });

      it('does not reseal over a file another process changed meanwhile', async () => {
        vi.mocked(fs.readFile)
          .mockResolvedValueOnce(JSON.stringify([mockCredentials]))
          .mockResolvedValueOnce(sealed([]));

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.get('test-server')).toEqual(mockCredentials);
        expect(atomicWriteFile).not.toHaveBeenCalled();
      });

      it('reads nothing from a file sealed with another key', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(
          sealText(
            {
              ...testSecretKey,
              key: Buffer.alloc(32, 9),
              id: 'another-key-00000',
            },
            JSON.stringify([mockCredentials]),
            ASSOCIATED_DATA,
          ),
        );

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.size).toBe(0);
        expect(atomicWriteFile).not.toHaveBeenCalled();
        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to load MCP OAuth tokens'),
        );
      });

      it('should handle corrupted token file gracefully', async () => {
        vi.mocked(fs.readFile).mockResolvedValue('invalid json');

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.size).toBe(0);
        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to load MCP OAuth tokens'),
        );
      });

      it('should handle file read errors other than ENOENT', async () => {
        const error = new Error('Permission denied');
        vi.mocked(fs.readFile).mockRejectedValue(error);

        const tokens = await tokenStorage.getAllCredentials();

        expect(tokens.size).toBe(0);
        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to load MCP OAuth tokens'),
        );
      });
    });

    describe('saveToken', () => {
      it('sets aside a file it cannot open instead of overwriting it', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(
          sealText(
            {
              ...testSecretKey,
              key: Buffer.alloc(32, 9),
              id: 'another-key-00000',
            },
            JSON.stringify([mockCredentials]),
            ASSOCIATED_DATA,
          ),
        );
        vi.mocked(fs.rename).mockResolvedValue(undefined);
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        await tokenStorage.saveToken('new-server', mockToken);

        expect(fs.rename).toHaveBeenCalledTimes(1);
        expect(vi.mocked(fs.rename).mock.calls[0][1]).toMatch(
          /\.unreadable-\d{8}-\d{6}\.bak$/,
        );
        expect(
          openWritten(vi.mocked(atomicWriteFile).mock.calls[0]).map(
            (c: OAuthCredentials) => c.serverName,
          ),
        ).toEqual(['new-server']);
      });

      it('writes nothing while the secret key cannot be read', async () => {
        const { UnreachableSecretKeyError } = await import(
          './token-storage/secret-key.js'
        );
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));
        keyState.error = new UnreachableSecretKeyError(
          testSecretKey.filePath,
          'keyring-failed',
          { cause: new Error('locked') },
        );

        await expect(
          tokenStorage.saveToken('new-server', mockToken),
        ).rejects.toBeInstanceOf(UnreachableSecretKeyError);
        expect(fs.rename).not.toHaveBeenCalled();
        expect(atomicWriteFile).not.toHaveBeenCalled();
      });

      it('never writes the token in plain text', async () => {
        vi.mocked(fs.readFile).mockRejectedValue({ code: 'ENOENT' });
        vi.mocked(fs.mkdir).mockResolvedValue(undefined);
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        await tokenStorage.saveToken('server1', mockToken);

        const written = vi.mocked(atomicWriteFile).mock.calls[0][1] as string;
        expect(written).not.toContain(mockToken.accessToken);
        expect(written).not.toContain(mockToken.refreshToken);
        expect(
          openWritten(vi.mocked(atomicWriteFile).mock.calls[0])[0],
        ).toEqual(
          expect.objectContaining({ serverName: 'server1', token: mockToken }),
        );
        expect(stderrWriteSpy).not.toHaveBeenCalled();
      });

      it('should save token with restricted permissions', async () => {
        vi.mocked(fs.readFile).mockRejectedValue({ code: 'ENOENT' });
        vi.mocked(fs.mkdir).mockResolvedValue(undefined);
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        await tokenStorage.saveToken(
          'test-server',
          mockToken,
          'client-id',
          'https://token.url',
        );

        expect(fs.mkdir).toHaveBeenCalledWith(
          path.join('/mock/home', O1CODE_DIR),
          { recursive: true },
        );
        expect(atomicWriteFile).toHaveBeenCalledWith(
          path.join('/mock/home', O1CODE_DIR, 'mcp-oauth-tokens.json'),
          expect.stringMatching(/^o1s2:/),
          { mode: 0o600, forceMode: true, noFollow: true },
        );
        expect(
          openWritten(vi.mocked(atomicWriteFile).mock.calls[0])[0].serverName,
        ).toBe('test-server');
      });

      it('should update existing token for same server', async () => {
        const existingCredentials: OAuthCredentials = {
          ...mockCredentials,
          serverName: 'existing-server',
        };
        vi.mocked(fs.readFile).mockResolvedValue(sealed([existingCredentials]));
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        const newToken: OAuthToken = {
          ...mockToken,
          accessToken: 'new_access_token',
        };
        await tokenStorage.saveToken('existing-server', newToken);

        const savedData = openWritten(vi.mocked(atomicWriteFile).mock.calls[0]);

        expect(savedData).toHaveLength(1);
        expect(savedData[0].token.accessToken).toBe('new_access_token');
        expect(savedData[0].serverName).toBe('existing-server');
      });

      it('should handle write errors gracefully', async () => {
        vi.mocked(fs.readFile).mockRejectedValue({ code: 'ENOENT' });
        vi.mocked(fs.mkdir).mockResolvedValue(undefined);
        const writeError = new Error('Disk full');
        vi.mocked(atomicWriteFile).mockRejectedValue(writeError);

        await expect(
          tokenStorage.saveToken('test-server', mockToken),
        ).rejects.toThrow('Disk full');

        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to save MCP OAuth token'),
        );
      });
    });

    describe('getCredentials', () => {
      it('should return token for existing server', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));

        const result = await tokenStorage.getCredentials('test-server');

        expect(result).toEqual(mockCredentials);
      });

      it('should return null for non-existent server', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));

        const result = await tokenStorage.getCredentials('non-existent');

        expect(result).toBeNull();
      });

      it('should return null when no tokens file exists', async () => {
        vi.mocked(fs.readFile).mockRejectedValue({ code: 'ENOENT' });

        const result = await tokenStorage.getCredentials('test-server');

        expect(result).toBeNull();
      });
    });

    describe('deleteCredentials', () => {
      it('should remove token for specific server', async () => {
        const credentials1: OAuthCredentials = {
          ...mockCredentials,
          serverName: 'server1',
        };
        const credentials2: OAuthCredentials = {
          ...mockCredentials,
          serverName: 'server2',
        };
        vi.mocked(fs.readFile).mockResolvedValue(
          sealed([credentials1, credentials2]),
        );
        vi.mocked(atomicWriteFile).mockResolvedValue(undefined);

        await tokenStorage.deleteCredentials('server1');

        const savedData = openWritten(vi.mocked(atomicWriteFile).mock.calls[0]);

        expect(savedData).toHaveLength(1);
        expect(savedData[0].serverName).toBe('server2');
      });

      it('should remove token file when no tokens remain', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));
        vi.mocked(fs.unlink).mockResolvedValue(undefined);

        await tokenStorage.deleteCredentials('test-server');

        expect(fs.unlink).toHaveBeenCalledWith(
          path.join('/mock/home', O1CODE_DIR, 'mcp-oauth-tokens.json'),
        );
        expect(atomicWriteFile).not.toHaveBeenCalled();
      });

      it('should handle removal of non-existent token gracefully', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));

        await tokenStorage.deleteCredentials('non-existent');

        expect(atomicWriteFile).not.toHaveBeenCalled();
        expect(fs.unlink).not.toHaveBeenCalled();
      });

      it('should handle file operation errors gracefully', async () => {
        vi.mocked(fs.readFile).mockResolvedValue(sealed([mockCredentials]));
        vi.mocked(fs.unlink).mockRejectedValue(new Error('Permission denied'));

        await tokenStorage.deleteCredentials('test-server');

        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to remove MCP OAuth token'),
        );
      });
    });

    describe('isTokenExpired', () => {
      it('should return false for token without expiry', () => {
        const tokenWithoutExpiry: OAuthToken = { ...mockToken };
        delete tokenWithoutExpiry.expiresAt;

        const result = tokenStorage.isTokenExpired(tokenWithoutExpiry);

        expect(result).toBe(false);
      });

      it('should return false for valid token', () => {
        const futureToken: OAuthToken = {
          ...mockToken,
          expiresAt: Date.now() + ONE_HR_MS,
        };

        const result = tokenStorage.isTokenExpired(futureToken);

        expect(result).toBe(false);
      });

      it('should return true for expired token', () => {
        const expiredToken: OAuthToken = {
          ...mockToken,
          expiresAt: Date.now() - ONE_HR_MS,
        };

        const result = tokenStorage.isTokenExpired(expiredToken);

        expect(result).toBe(true);
      });

      it('should return true for token expiring within buffer time', () => {
        const soonToExpireToken: OAuthToken = {
          ...mockToken,
          expiresAt: Date.now() + 60000, // 1 minute from now (within 5-minute buffer)
        };

        const result = tokenStorage.isTokenExpired(soonToExpireToken);

        expect(result).toBe(true);
      });
    });

    describe('clearAll', () => {
      it('should remove token file successfully', async () => {
        vi.mocked(fs.unlink).mockResolvedValue(undefined);

        await tokenStorage.clearAll();

        expect(fs.unlink).toHaveBeenCalledWith(
          path.join('/mock/home', O1CODE_DIR, 'mcp-oauth-tokens.json'),
        );
      });

      it('should handle non-existent file gracefully', async () => {
        vi.mocked(fs.unlink).mockRejectedValue({ code: 'ENOENT' });

        await tokenStorage.clearAll();

        expect(mockDebugLogger.error).not.toHaveBeenCalled();
      });

      it('should handle other file errors gracefully', async () => {
        vi.mocked(fs.unlink).mockRejectedValue(new Error('Permission denied'));

        await tokenStorage.clearAll();

        expect(mockDebugLogger.error).toHaveBeenCalledWith(
          expect.stringContaining('Failed to clear MCP OAuth tokens'),
        );
      });
    });
  });

  describe('with encrypted flag true', () => {
    beforeEach(async () => {
      await loadStorageModule();
      stderrWriteSpy = vi
        .spyOn(process.stderr, 'write')
        .mockImplementation((() => true) as typeof process.stderr.write);
      vi.stubEnv(FORCE_ENCRYPTED_FILE_ENV_VAR, 'true');
      tokenStorage = new MCPOAuthTokenStorage();

      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });

    it('should use HybridTokenStorage to list all credentials', async () => {
      mockHybridTokenStorage.getAllCredentials.mockResolvedValue(new Map());
      const servers = await tokenStorage.getAllCredentials();
      expect(mockHybridTokenStorage.getAllCredentials).toHaveBeenCalled();
      expect(servers).toEqual(new Map());
    });

    it('should use HybridTokenStorage to list servers', async () => {
      mockHybridTokenStorage.listServers.mockResolvedValue(['server1']);
      const servers = await tokenStorage.listServers();
      expect(mockHybridTokenStorage.listServers).toHaveBeenCalled();
      expect(servers).toEqual(['server1']);
    });

    it('should use HybridTokenStorage to set credentials', async () => {
      await tokenStorage.setCredentials(mockCredentials);
      expect(mockHybridTokenStorage.setCredentials).toHaveBeenCalledWith(
        mockCredentials,
      );
    });

    it('should use HybridTokenStorage to save a token', async () => {
      const serverName = 'server1';
      const now = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(now);

      await tokenStorage.saveToken(
        serverName,
        mockToken,
        'clientId',
        'tokenUrl',
        'mcpUrl',
      );

      const expectedCredential: OAuthCredentials = {
        serverName,
        token: mockToken,
        clientId: 'clientId',
        tokenUrl: 'tokenUrl',
        mcpServerUrl: 'mcpUrl',
        updatedAt: now,
      };

      expect(mockHybridTokenStorage.setCredentials).toHaveBeenCalledWith(
        expectedCredential,
      );
      expect(path.dirname).toHaveBeenCalled();
      expect(fs.mkdir).toHaveBeenCalled();
    });

    it('should use HybridTokenStorage to get credentials', async () => {
      mockHybridTokenStorage.getCredentials.mockResolvedValue(mockCredentials);
      const result = await tokenStorage.getCredentials('server1');
      expect(mockHybridTokenStorage.getCredentials).toHaveBeenCalledWith(
        'server1',
      );
      expect(result).toBe(mockCredentials);
    });

    it('should use HybridTokenStorage to delete credentials', async () => {
      await tokenStorage.deleteCredentials('server1');
      expect(mockHybridTokenStorage.deleteCredentials).toHaveBeenCalledWith(
        'server1',
      );
    });

    it('should use HybridTokenStorage to clear all tokens', async () => {
      await tokenStorage.clearAll();
      expect(mockHybridTokenStorage.clearAll).toHaveBeenCalled();
    });
  });
});
