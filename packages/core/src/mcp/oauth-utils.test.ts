/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  OAuthAuthorizationServerMetadata,
  OAuthProtectedResourceMetadata,
} from './oauth-utils.js';
import { OAuthUtils } from './oauth-utils.js';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('OAuthUtils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('buildWellKnownUrls', () => {
    it('should build standard root-based URLs by default', () => {
      const urls = OAuthUtils.buildWellKnownUrls('https://example.com/mcp');
      expect(urls.protectedResource).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
      expect(urls.authorizationServer).toBe(
        'https://example.com/.well-known/oauth-authorization-server',
      );
    });

    it('should build path-based URLs when includePathSuffix is true', () => {
      const urls = OAuthUtils.buildWellKnownUrls(
        'https://example.com/mcp',
        true,
      );
      expect(urls.protectedResource).toBe(
        'https://example.com/.well-known/oauth-protected-resource/mcp',
      );
      expect(urls.authorizationServer).toBe(
        'https://example.com/.well-known/oauth-authorization-server/mcp',
      );
    });

    it('should handle root path correctly', () => {
      const urls = OAuthUtils.buildWellKnownUrls('https://example.com', true);
      expect(urls.protectedResource).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
      expect(urls.authorizationServer).toBe(
        'https://example.com/.well-known/oauth-authorization-server',
      );
    });

    it('should handle trailing slash in path', () => {
      const urls = OAuthUtils.buildWellKnownUrls(
        'https://example.com/mcp/',
        true,
      );
      expect(urls.protectedResource).toBe(
        'https://example.com/.well-known/oauth-protected-resource/mcp',
      );
      expect(urls.authorizationServer).toBe(
        'https://example.com/.well-known/oauth-authorization-server/mcp',
      );
    });
  });

  describe('fetchProtectedResourceMetadata', () => {
    const mockResourceMetadata: OAuthProtectedResourceMetadata = {
      resource: 'https://api.example.com',
      authorization_servers: ['https://auth.example.com'],
      bearer_methods_supported: ['header'],
    };

    it('should fetch protected resource metadata successfully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResourceMetadata),
      });

      const result = await OAuthUtils.fetchProtectedResourceMetadata(
        'https://example.com/.well-known/oauth-protected-resource',
      );

      expect(result).toEqual(mockResourceMetadata);
    });

    it('should return null when fetch fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
      });

      const result = await OAuthUtils.fetchProtectedResourceMetadata(
        'https://example.com/.well-known/oauth-protected-resource',
      );

      expect(result).toBeNull();
    });
  });

  describe('fetchAuthorizationServerMetadata', () => {
    const mockAuthServerMetadata: OAuthAuthorizationServerMetadata = {
      issuer: 'https://auth.example.com',
      authorization_endpoint: 'https://auth.example.com/authorize',
      token_endpoint: 'https://auth.example.com/token',
      scopes_supported: ['read', 'write'],
    };

    it('should fetch authorization server metadata successfully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockAuthServerMetadata),
      });

      const result = await OAuthUtils.fetchAuthorizationServerMetadata(
        'https://auth.example.com/.well-known/oauth-authorization-server',
      );

      expect(result).toEqual(mockAuthServerMetadata);
    });

    it('should return null when fetch fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
      });

      const result = await OAuthUtils.fetchAuthorizationServerMetadata(
        'https://auth.example.com/.well-known/oauth-authorization-server',
      );

      expect(result).toBeNull();
    });
  });

  describe('discoverAuthorizationServerMetadataForEndpoint', () => {
    const issuer = 'https://project.example.co/auth/v1';
    const metadata: OAuthAuthorizationServerMetadata = {
      issuer,
      authorization_endpoint: `${issuer}/oauth/authorize`,
      token_endpoint: `${issuer}/oauth/token`,
      registration_endpoint: `${issuer}/oauth/clients/register`,
    };

    it('finds an issuer with a path along the endpoint path', async () => {
      mockFetch.mockImplementation(async (url: string) =>
        url ===
        'https://project.example.co/.well-known/oauth-authorization-server/auth/v1'
          ? { ok: true, json: () => Promise.resolve(metadata) }
          : { ok: false },
      );

      const result =
        await OAuthUtils.discoverAuthorizationServerMetadataForEndpoint(
          `${issuer}/oauth/authorize`,
        );

      expect(result).toEqual(metadata);
      // The deeper prefix /auth/v1/oauth is tried first and is not the issuer.
      expect(mockFetch).toHaveBeenCalledWith(
        'https://project.example.co/.well-known/oauth-authorization-server/auth/v1/oauth',
      );
    });

    it('skips a document whose issuer is not the tried prefix', async () => {
      mockFetch.mockImplementation(async (url: string) =>
        url.startsWith(
          'https://project.example.co/.well-known/oauth-authorization-server/auth/v1/oauth',
        )
          ? {
              ok: true,
              json: () =>
                Promise.resolve({
                  ...metadata,
                  issuer: 'https://other.example',
                }),
            }
          : url ===
              'https://project.example.co/.well-known/oauth-authorization-server/auth/v1'
            ? { ok: true, json: () => Promise.resolve(metadata) }
            : { ok: false },
      );

      const result =
        await OAuthUtils.discoverAuthorizationServerMetadataForEndpoint(
          `${issuer}/oauth/authorize`,
        );

      expect(result?.issuer).toBe(issuer);
    });

    it('skips a document for the prefix that does not own the endpoint', async () => {
      mockFetch.mockImplementation(async (url: string) =>
        url ===
        'https://project.example.co/.well-known/oauth-authorization-server/auth/v1'
          ? {
              ok: true,
              json: () =>
                Promise.resolve({
                  ...metadata,
                  authorization_endpoint: `${issuer}/elsewhere`,
                }),
            }
          : { ok: false },
      );

      const result =
        await OAuthUtils.discoverAuthorizationServerMetadataForEndpoint(
          `${issuer}/oauth/authorize`,
        );

      expect(result).toBeNull();
    });

    it('falls back to the origin when no path prefix is an issuer', async () => {
      const rootMetadata = { ...metadata, issuer: 'https://auth.example.com' };
      mockFetch.mockImplementation(async (url: string) =>
        url ===
        'https://auth.example.com/.well-known/oauth-authorization-server'
          ? { ok: true, json: () => Promise.resolve(rootMetadata) }
          : { ok: false },
      );

      const result =
        await OAuthUtils.discoverAuthorizationServerMetadataForEndpoint(
          'https://auth.example.com/oauth2/v1/authorize',
        );

      expect(result).toEqual(rootMetadata);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://auth.example.com/oauth2/v1/.well-known/openid-configuration',
      );
    });
  });

  describe('discoverAuthorizationServerMetadata', () => {
    const mockAuthServerMetadata: OAuthAuthorizationServerMetadata = {
      issuer: 'https://auth.example.com',
      authorization_endpoint: 'https://auth.example.com/authorize',
      token_endpoint: 'https://auth.example.com/token',
      scopes_supported: ['read', 'write'],
    };

    it('should handle URLs without path components correctly', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: false,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockAuthServerMetadata),
        });

      const result = await OAuthUtils.discoverAuthorizationServerMetadata(
        'https://auth.example.com/',
      );

      expect(result).toEqual(mockAuthServerMetadata);

      expect(mockFetch).nthCalledWith(
        1,
        'https://auth.example.com/.well-known/oauth-authorization-server',
      );
      expect(mockFetch).nthCalledWith(
        2,
        'https://auth.example.com/.well-known/openid-configuration',
      );
    });

    it('should handle URLs with path components correctly', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: false,
        })
        .mockResolvedValueOnce({
          ok: false,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockAuthServerMetadata),
        });

      const result = await OAuthUtils.discoverAuthorizationServerMetadata(
        'https://auth.example.com/mcp',
      );

      expect(result).toEqual(mockAuthServerMetadata);

      expect(mockFetch).nthCalledWith(
        1,
        'https://auth.example.com/.well-known/oauth-authorization-server/mcp',
      );
      expect(mockFetch).nthCalledWith(
        2,
        'https://auth.example.com/.well-known/openid-configuration/mcp',
      );
      expect(mockFetch).nthCalledWith(
        3,
        'https://auth.example.com/mcp/.well-known/openid-configuration',
      );
    });
  });

  describe('metadataToOAuthConfig', () => {
    it('should convert metadata to OAuth config', () => {
      const metadata: OAuthAuthorizationServerMetadata = {
        issuer: 'https://auth.example.com',
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
        scopes_supported: ['read', 'write'],
      };

      const config = OAuthUtils.metadataToOAuthConfig(metadata);

      expect(config).toEqual({
        authorizationUrl: 'https://auth.example.com/authorize',
        tokenUrl: 'https://auth.example.com/token',
        scopes: ['read', 'write'],
      });
    });

    it('should handle empty scopes', () => {
      const metadata: OAuthAuthorizationServerMetadata = {
        issuer: 'https://auth.example.com',
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
      };

      const config = OAuthUtils.metadataToOAuthConfig(metadata);

      expect(config.scopes).toEqual([]);
    });
  });

  describe('parseWWWAuthenticateHeader', () => {
    it('should parse resource metadata URI from WWW-Authenticate header', () => {
      const header =
        'Bearer realm="example", resource_metadata="https://example.com/.well-known/oauth-protected-resource"';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
    });

    it('should parse resource metadata URI with optional whitespace around equals', () => {
      const header =
        'Bearer realm="example", resource_metadata = "https://example.com/.well-known/oauth-protected-resource"';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
    });

    it('should parse single-quoted resource metadata URI', () => {
      const header =
        'Bearer realm="example", resource_metadata=\'https://example.com/.well-known/oauth-protected-resource\'';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
    });

    it('should preserve apostrophes inside double-quoted resource metadata URI', () => {
      const header =
        'Bearer resource_metadata="https://example.com/.well-known/oauth-protected-resource?name=o\'hara"';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBe(
        "https://example.com/.well-known/oauth-protected-resource?name=o'hara",
      );
    });

    it('should ignore apostrophes in other auth params', () => {
      const header =
        'Bearer ext=can\'t, resource_metadata="https://example.com/.well-known/oauth-protected-resource"';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBe(
        'https://example.com/.well-known/oauth-protected-resource',
      );
    });

    it('should return null when no resource metadata URI is found', () => {
      const header = 'Bearer realm="example"';
      const result = OAuthUtils.parseWWWAuthenticateHeader(header);
      expect(result).toBeNull();
    });

    it('should not parse malformed resource metadata values', () => {
      expect(
        OAuthUtils.parseWWWAuthenticateHeader(
          'Bearer resource_metadata=https://example.com/.well-known/oauth-protected-resource',
        ),
      ).toBeNull();
      expect(
        OAuthUtils.parseWWWAuthenticateHeader('Bearer resource_metadata=""'),
      ).toBeNull();
      expect(
        OAuthUtils.parseWWWAuthenticateHeader(
          'Bearer resource_metadata=\'https://example.com/.well-known/oauth-protected-resource"',
        ),
      ).toBeNull();
    });

    it('should only parse standalone resource metadata params', () => {
      expect(
        OAuthUtils.parseWWWAuthenticateHeader(
          'Bearer not_resource_metadata="https://example.com/.well-known/oauth-protected-resource"',
        ),
      ).toBeNull();
      expect(
        OAuthUtils.parseWWWAuthenticateHeader(
          'Bearer error_description="missing, resource_metadata=\'https://example.com/.well-known/oauth-protected-resource\'"',
        ),
      ).toBeNull();
    });
  });

  describe('extractBaseUrl', () => {
    it('should extract base URL from MCP server URL', () => {
      const result = OAuthUtils.extractBaseUrl('https://example.com/mcp/v1');
      expect(result).toBe('https://example.com');
    });

    it('should handle URLs with ports', () => {
      const result = OAuthUtils.extractBaseUrl(
        'https://example.com:8080/mcp/v1',
      );
      expect(result).toBe('https://example.com:8080');
    });
  });

  describe('isSSEEndpoint', () => {
    it('should return true for SSE endpoints', () => {
      expect(OAuthUtils.isSSEEndpoint('https://example.com/sse')).toBe(true);
      expect(OAuthUtils.isSSEEndpoint('https://example.com/api/v1/sse')).toBe(
        true,
      );
    });

    it('should return true for non-MCP endpoints', () => {
      expect(OAuthUtils.isSSEEndpoint('https://example.com/api')).toBe(true);
    });

    it('should return false for MCP endpoints', () => {
      expect(OAuthUtils.isSSEEndpoint('https://example.com/mcp')).toBe(false);
      expect(OAuthUtils.isSSEEndpoint('https://example.com/api/mcp/v1')).toBe(
        false,
      );
    });
  });

  describe('buildResourceParameter', () => {
    it('should return canonical URI with full path', () => {
      const result = OAuthUtils.buildResourceParameter(
        'https://example.com/oauth/token',
      );
      expect(result).toBe('https://example.com/oauth/token');
    });

    it('should handle URLs with ports', () => {
      const result = OAuthUtils.buildResourceParameter(
        'https://example.com:8080/oauth/token',
      );
      expect(result).toBe('https://example.com:8080/oauth/token');
    });

    it('should strip query and fragment per RFC 8707', () => {
      const result = OAuthUtils.buildResourceParameter(
        'https://example.com/mcp?foo=bar#frag',
      );
      expect(result).toBe('https://example.com/mcp');
    });

    it('should remove trailing slash from paths', () => {
      expect(
        OAuthUtils.buildResourceParameter('https://example.com/mcp/'),
      ).toBe('https://example.com/mcp');
    });

    it('should handle root URL consistently', () => {
      // Both "https://example.com" and "https://example.com/" should
      // produce the same canonical form without trailing slash
      expect(OAuthUtils.buildResourceParameter('https://example.com')).toBe(
        'https://example.com',
      );
      expect(OAuthUtils.buildResourceParameter('https://example.com/')).toBe(
        'https://example.com',
      );
    });

    // Regression test.
    // Per MCP spec, resource should be the canonical URI including the path,
    // so multi-tenant servers can distinguish between different MCP servers.
    it('should preserve full path for multi-tenant MCP servers', () => {
      const result = OAuthUtils.buildResourceParameter(
        'https://mcp.example.com/wiki/mcp',
      );
      // Must include the full path, not just the host
      expect(result).toBe('https://mcp.example.com/wiki/mcp');
    });
  });

  describe('discoverOAuthConfig', () => {
    it('should use scopes from protected resource metadata when available', async () => {
      // This test verifies the fix for the issue where scopes from
      // protected resource metadata were not being used
      const mockResourceMetadata: OAuthProtectedResourceMetadata = {
        resource: 'https://www.modelscope.cn/mcp-server',
        authorization_servers: ['https://www.modelscope.cn'],
        scopes_supported: [
          'openid',
          'profile',
          'list-operational-mcp',
          'manage-mcp-deployment',
        ],
      };

      const mockAuthServerMetadata: OAuthAuthorizationServerMetadata = {
        issuer: 'https://www.modelscope.cn',
        authorization_endpoint: 'https://www.modelscope.cn/oauth/authorize',
        token_endpoint: 'https://www.modelscope.cn/oauth/token',
        // Note: scopes_supported is NOT present in auth server metadata
      };

      mockFetch
        // First call: fetch protected resource metadata
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockResourceMetadata),
        })
        // Second call: fetch authorization server metadata
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockAuthServerMetadata),
        });

      const result = await OAuthUtils.discoverOAuthConfig(
        'https://www.modelscope.cn/mcp-server',
      );

      expect(result).not.toBeNull();
      expect(result!.scopes).toEqual([
        'openid',
        'profile',
        'list-operational-mcp',
        'manage-mcp-deployment',
      ]);
    });

    it('should prefer protected resource scopes over auth server scopes', async () => {
      const mockResourceMetadata: OAuthProtectedResourceMetadata = {
        resource: 'https://example.com/mcp',
        authorization_servers: ['https://auth.example.com'],
        scopes_supported: ['mcp-read', 'mcp-write'],
      };

      const mockAuthServerMetadata: OAuthAuthorizationServerMetadata = {
        issuer: 'https://auth.example.com',
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
        scopes_supported: ['read', 'write', 'admin'], // Different scopes
      };

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockResourceMetadata),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockAuthServerMetadata),
        });

      const result = await OAuthUtils.discoverOAuthConfig(
        'https://example.com/mcp',
      );

      expect(result).not.toBeNull();
      // Should use protected resource scopes, not auth server scopes
      expect(result!.scopes).toEqual(['mcp-read', 'mcp-write']);
    });
  });
});
