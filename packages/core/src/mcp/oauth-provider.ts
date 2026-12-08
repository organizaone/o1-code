/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import * as http from 'node:http';
import * as crypto from 'node:crypto';
import { URL } from 'node:url';
import type { EventEmitter } from 'node:events';
import { openBrowserSecurely } from '../utils/secure-browser-launcher.js';
import type { OAuthToken } from './token-storage/types.js';
import { MCPOAuthTokenStorage } from './oauth-token-storage.js';
import { getErrorMessage } from '../utils/errors.js';
import { OAuthUtils } from './oauth-utils.js';
import { createDebugLogger } from '../utils/debugLogger.js';
import {
  MCP_OAUTH_CLIENT_NAME,
  OAUTH_REDIRECT_PORT,
  OAUTH_REDIRECT_PATH,
} from './constants.js';

export const OAUTH_DISPLAY_MESSAGE_EVENT = 'oauth-display-message' as const;
export const OAUTH_AUTH_URL_EVENT = 'oauth-auth-url' as const;

/**
 * Structured display message for i18n support.
 * The `key` is the i18n translation key (English text as key).
 * The `params` are optional interpolation parameters.
 */
export interface OAuthDisplayMessage {
  key: string;
  params?: Record<string, string>;
}

/** Payload type for OAuth display message events: structured i18n message or plain string. */
export type OAuthDisplayPayload = string | OAuthDisplayMessage;

const debugLogger = createDebugLogger('MCP_OAUTH');

// Cancels the active OAuth callback listener. If a new authentication starts
// before the previous one finishes (e.g. user navigated back and re-entered),
// the old listener is closed and its sign-in fails instead of waiting forever.
let cancelActiveCallback: (() => void) | null = null;

/**
 * OAuth configuration for an MCP server.
 */
export interface MCPOAuthConfig {
  enabled?: boolean; // Whether OAuth is enabled for this server
  clientId?: string;
  clientSecret?: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  scopes?: string[];
  audiences?: string[];
  redirectUri?: string;
  tokenParamName?: string; // For SSE connections, specifies the query parameter name for the token
  registrationUrl?: string;
}

/**
 * OAuth authorization response.
 */
export interface OAuthAuthorizationResponse {
  code: string;
  state: string;
}

/**
 * OAuth token response from the authorization server.
 */
export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}

function parseExpiresIn(value: unknown): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  const seconds =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value.trim())
        ? Number(value.trim())
        : NaN;

  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new Error(`Invalid expires_in value: ${String(value)}`);
  }

  return seconds;
}

function normalizeTokenResponse(
  response: OAuthTokenResponse,
): OAuthTokenResponse {
  return {
    ...response,
    expires_in: parseExpiresIn(response.expires_in),
  };
}

/**
 * Dynamic client registration request.
 */
export interface OAuthClientRegistrationRequest {
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
  code_challenge_method?: string[];
  scope?: string;
}

/**
 * Dynamic client registration response.
 */
export interface OAuthClientRegistrationResponse {
  client_id: string;
  client_secret?: string;
  client_id_issued_at?: number;
  client_secret_expires_at?: number;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
  code_challenge_method?: string[];
  scope?: string;
}

/**
 * PKCE (Proof Key for Code Exchange) parameters.
 */
interface PKCEParams {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

const HTTP_OK = 200;

/**
 * A callback listener bound to a loopback port, waiting for the redirect.
 */
interface CallbackListener {
  port: number;
  response: Promise<OAuthAuthorizationResponse>;
  close(): void;
}

function loopbackRedirectUri(host: '127.0.0.1' | 'localhost', port: number) {
  return `http://${host}:${port}${OAUTH_REDIRECT_PATH}`;
}

function loopbackPort(redirectUri: string | undefined): number | undefined {
  if (!redirectUri) return undefined;
  try {
    const url = new URL(redirectUri);
    if (
      url.protocol !== 'http:' ||
      // The listener binds IPv4 only, so an IPv6 loopback redirect cannot work.
      !['127.0.0.1', 'localhost'].includes(url.hostname) ||
      !url.port
    ) {
      return undefined;
    }
    return Number(url.port);
  } catch {
    return undefined;
  }
}

function isAddressInUse(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'EADDRINUSE';
}

/**
 * Provider for handling OAuth authentication for MCP servers.
 */
export class MCPOAuthProvider {
  private readonly tokenStorage: MCPOAuthTokenStorage;

  constructor(tokenStorage: MCPOAuthTokenStorage = new MCPOAuthTokenStorage()) {
    this.tokenStorage = tokenStorage;
  }

  /**
   * Register a client dynamically with the OAuth server.
   *
   * @param registrationUrl The client registration endpoint URL
   * @param config OAuth configuration
   * @param redirectUri The redirect URI to register
   * @returns The registered client information
   */
  private async registerClient(
    registrationUrl: string,
    config: MCPOAuthConfig,
    redirectUri: string,
  ): Promise<OAuthClientRegistrationResponse> {
    const registrationRequest: OAuthClientRegistrationRequest = {
      client_name: MCP_OAUTH_CLIENT_NAME,
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none', // Public client
      code_challenge_method: ['S256'],
      scope: config.scopes?.join(' ') || '',
    };

    const response = await fetch(registrationUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(registrationRequest),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Client registration failed: ${response.status} ${response.statusText} - ${errorText}`,
      );
    }

    return (await response.json()) as OAuthClientRegistrationResponse;
  }

  /**
   * Register a client for a loopback redirect on the given port: 127.0.0.1
   * first (RFC 8252 §8.3), localhost when the server refuses it.
   */
  private async registerLoopbackClient(
    registrationUrl: string,
    config: MCPOAuthConfig,
    port: number,
  ): Promise<{
    registration: OAuthClientRegistrationResponse;
    redirectUri: string;
  }> {
    const ipRedirectUri = loopbackRedirectUri('127.0.0.1', port);
    try {
      return {
        registration: await this.registerClient(
          registrationUrl,
          config,
          ipRedirectUri,
        ),
        redirectUri: ipRedirectUri,
      };
    } catch (error) {
      debugLogger.debug(
        `Registration with ${ipRedirectUri} failed, retrying with localhost: ${getErrorMessage(error)}`,
      );
      const hostRedirectUri = loopbackRedirectUri('localhost', port);
      return {
        registration: await this.registerClient(
          registrationUrl,
          config,
          hostRedirectUri,
        ),
        redirectUri: hostRedirectUri,
      };
    }
  }

  /**
   * The client registered by an earlier sign-in to the same server, with the
   * loopback redirect URI it was registered for.
   */
  private async readStoredLoopbackClient(
    serverName: string,
    config: MCPOAuthConfig,
    mcpServerUrl: string | undefined,
  ): Promise<{ clientId: string; redirectUri: string } | undefined> {
    try {
      const credentials = await this.tokenStorage.getCredentials(serverName);
      if (
        !credentials?.clientId ||
        !credentials.redirectUri ||
        loopbackPort(credentials.redirectUri) === undefined ||
        credentials.tokenUrl !== config.tokenUrl ||
        credentials.mcpServerUrl !== mcpServerUrl
      ) {
        return undefined;
      }
      return {
        clientId: credentials.clientId,
        redirectUri: credentials.redirectUri,
      };
    } catch (error) {
      debugLogger.debug(
        `Could not read the stored OAuth client: ${getErrorMessage(error)}`,
      );
      return undefined;
    }
  }

  /**
   * Keep the stored token but stop reusing its client for new sign-ins.
   */
  private async forgetStoredLoopbackClient(serverName: string): Promise<void> {
    try {
      const credentials = await this.tokenStorage.getCredentials(serverName);
      if (credentials?.redirectUri) {
        const { redirectUri: _dropped, ...rest } = credentials;
        await this.tokenStorage.setCredentials(rest);
      }
    } catch (error) {
      debugLogger.debug(
        `Could not forget the stored OAuth client: ${getErrorMessage(error)}`,
      );
    }
  }

  /**
   * Discover OAuth configuration from an MCP server URL.
   *
   * @param mcpServerUrl The MCP server URL
   * @returns OAuth configuration if discovered, null otherwise
   */
  private async discoverOAuthFromMCPServer(
    mcpServerUrl: string,
  ): Promise<MCPOAuthConfig | null> {
    // Use the full URL with path preserved for OAuth discovery
    return OAuthUtils.discoverOAuthConfig(mcpServerUrl);
  }

  /**
   * Generate PKCE parameters for OAuth flow.
   *
   * @returns PKCE parameters including code verifier, challenge, and state
   */
  private generatePKCEParams(): PKCEParams {
    // Generate code verifier (43-128 characters)
    const codeVerifier = crypto.randomBytes(32).toString('base64url');

    // Generate code challenge using SHA256
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    // Generate state for CSRF protection
    const state = crypto.randomBytes(16).toString('base64url');

    return { codeVerifier, codeChallenge, state };
  }

  /**
   * Start a local HTTP server on a loopback port to handle the OAuth callback.
   *
   * @param expectedState The state parameter to validate
   * @param preferredPort The port to try first
   * @param allowOtherPort Whether a busy preferred port falls back to a free one
   * @returns The bound port and a promise of the authorization response
   */
  private async startCallbackServer(
    expectedState: string,
    preferredPort: number,
    allowOtherPort: boolean,
  ): Promise<CallbackListener> {
    cancelActiveCallback?.();

    try {
      return await this.listenForCallback(expectedState, preferredPort);
    } catch (error) {
      if (!allowOtherPort || !isAddressInUse(error)) {
        throw error;
      }
      debugLogger.debug(
        `Port ${preferredPort} is in use; listening for the OAuth callback on a free port`,
      );
      return this.listenForCallback(expectedState, 0);
    }
  }

  private listenForCallback(
    expectedState: string,
    port: number,
  ): Promise<CallbackListener> {
    return new Promise((resolveListening, rejectListening) => {
      let resolve!: (value: OAuthAuthorizationResponse) => void;
      let reject!: (reason: unknown) => void;
      const response = new Promise<OAuthAuthorizationResponse>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      // The caller awaits the response only after registering and opening the
      // browser; a timeout before that must not surface as unhandled.
      response.catch(() => {});

      let listening = false;
      let closed = false;
      let timeout: ReturnType<typeof setTimeout> | null = null;
      const close = () => {
        if (closed) return;
        closed = true;
        if (timeout) clearTimeout(timeout);
        if (cancelActiveCallback === cancel) {
          cancelActiveCallback = null;
        }
        server.close();
      };
      const cancel = () => {
        close();
        reject(new Error('OAuth sign-in replaced by a newer one'));
      };

      const server = http.createServer(
        async (req: http.IncomingMessage, res: http.ServerResponse) => {
          try {
            const url = new URL(req.url!, 'http://127.0.0.1');

            if (url.pathname !== OAUTH_REDIRECT_PATH) {
              res.writeHead(404);
              res.end('Not found');
              return;
            }

            const code = url.searchParams.get('code');
            const state = url.searchParams.get('state');
            const error = url.searchParams.get('error');

            if (!state || state !== expectedState) {
              res.writeHead(400);
              res.end('Invalid state parameter');
              return;
            }

            if (error) {
              res.writeHead(HTTP_OK, { 'Content-Type': 'text/html' });
              res.end(`
              <html>
                <body>
                  <h1>Authentication Failed</h1>
                  <p>Error: ${(error as string).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
                  <p>${((url.searchParams.get('error_description') || '') as string).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
                  <p>You can close this window.</p>
                </body>
              </html>
            `);
              close();
              reject(new Error(`OAuth error: ${error}`));
              return;
            }

            if (!code) {
              res.writeHead(400);
              res.end('Missing code parameter');
              return;
            }

            // Send success response to browser
            res.writeHead(HTTP_OK, { 'Content-Type': 'text/html' });
            res.end(`
            <html>
              <body>
                <h1>Authentication Successful!</h1>
                <p>You can close this window and return to O1-Code.</p>
                <script>window.close();</script>
              </body>
            </html>
          `);

            close();
            resolve({ code, state });
          } catch (error) {
            close();
            reject(error);
          }
        },
      );

      server.on('error', (error) => {
        if (!listening) {
          rejectListening(error);
          return;
        }
        close();
        reject(error);
      });
      server.listen({ port, host: '127.0.0.1' }, () => {
        listening = true;
        const address = server.address();
        const boundPort =
          address && typeof address === 'object' ? address.port : port;
        debugLogger.debug(
          `OAuth callback server listening on port ${boundPort}`,
        );

        cancelActiveCallback = cancel;
        timeout = setTimeout(
          () => {
            close();
            reject(new Error('OAuth callback timeout'));
          },
          5 * 60 * 1000,
        );

        resolveListening({ port: boundPort, response, close });
      });
    });
  }

  /**
   * Build the authorization URL with PKCE parameters.
   *
   * @param config OAuth configuration
   * @param pkceParams PKCE parameters
   * @param mcpServerUrl The MCP server URL to use as the resource parameter
   * @returns The authorization URL
   */
  private buildAuthorizationUrl(
    config: MCPOAuthConfig,
    pkceParams: PKCEParams,
    mcpServerUrl?: string,
  ): string {
    const redirectUri =
      config.redirectUri ||
      `http://localhost:${OAUTH_REDIRECT_PORT}${OAUTH_REDIRECT_PATH}`;

    const params = new URLSearchParams({
      client_id: config.clientId!,
      response_type: 'code',
      redirect_uri: redirectUri,
      state: pkceParams.state,
      code_challenge: pkceParams.codeChallenge,
      code_challenge_method: 'S256',
    });

    if (config.scopes && config.scopes.length > 0) {
      params.append('scope', config.scopes.join(' '));
    }

    if (config.audiences && config.audiences.length > 0) {
      params.append('audience', config.audiences.join(' '));
    }

    // Add resource parameter for MCP OAuth spec compliance
    // Only add if we have an MCP server URL (indicates MCP OAuth flow, not standard OAuth)
    if (mcpServerUrl) {
      try {
        params.append(
          'resource',
          OAuthUtils.buildResourceParameter(mcpServerUrl),
        );
      } catch (error) {
        debugLogger.warn(
          `Could not add resource parameter: ${getErrorMessage(error)}`,
        );
      }
    }

    const url = new URL(config.authorizationUrl!);
    params.forEach((value, key) => {
      url.searchParams.append(key, value);
    });
    return url.toString();
  }

  /**
   * Exchange authorization code for tokens.
   *
   * @param config OAuth configuration
   * @param code Authorization code
   * @param codeVerifier PKCE code verifier
   * @param mcpServerUrl The MCP server URL to use as the resource parameter
   * @returns The token response
   */
  private async exchangeCodeForToken(
    config: MCPOAuthConfig,
    code: string,
    codeVerifier: string,
    mcpServerUrl?: string,
  ): Promise<OAuthTokenResponse> {
    const redirectUri =
      config.redirectUri ||
      `http://localhost:${OAUTH_REDIRECT_PORT}${OAUTH_REDIRECT_PATH}`;

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      client_id: config.clientId!,
    });

    if (config.clientSecret) {
      params.append('client_secret', config.clientSecret);
    }

    if (config.audiences && config.audiences.length > 0) {
      params.append('audience', config.audiences.join(' '));
    }

    // Add resource parameter for MCP OAuth spec compliance
    // Only add if we have an MCP server URL (indicates MCP OAuth flow, not standard OAuth)
    if (mcpServerUrl) {
      const resourceUrl = mcpServerUrl;
      try {
        params.append(
          'resource',
          OAuthUtils.buildResourceParameter(resourceUrl),
        );
      } catch (error) {
        debugLogger.warn(
          `Could not add resource parameter: ${getErrorMessage(error)}`,
        );
      }
    }

    const response = await fetch(config.tokenUrl!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json, application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const responseText = await response.text();
    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      // Try to parse error from form-urlencoded response
      let errorMessage: string | null = null;
      try {
        const errorParams = new URLSearchParams(responseText);
        const error = errorParams.get('error');
        const errorDescription = errorParams.get('error_description');
        if (error) {
          errorMessage = `Token exchange failed: ${error} - ${errorDescription || 'No description'}`;
        }
      } catch {
        // Fall back to raw error
      }
      throw new Error(
        errorMessage ||
          `Token exchange failed: ${response.status} - ${responseText}`,
      );
    }

    // Log unexpected content types for debugging
    if (
      !contentType.includes('application/json') &&
      !contentType.includes('application/x-www-form-urlencoded')
    ) {
      debugLogger.warn(
        `Token endpoint returned unexpected content-type: ${contentType}. ` +
          `Expected application/json or application/x-www-form-urlencoded. ` +
          `Will attempt to parse response.`,
      );
    }

    // Try to parse as JSON first, fall back to form-urlencoded
    try {
      return normalizeTokenResponse(
        JSON.parse(responseText) as OAuthTokenResponse,
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith('Invalid expires_in value')
      ) {
        throw error;
      }
      // Parse form-urlencoded response
      const tokenParams = new URLSearchParams(responseText);
      const accessToken = tokenParams.get('access_token');
      const tokenType = tokenParams.get('token_type') || 'Bearer';
      const expiresIn = tokenParams.get('expires_in');
      const refreshToken = tokenParams.get('refresh_token');
      const scope = tokenParams.get('scope');

      if (!accessToken) {
        // Check for error in response
        const error = tokenParams.get('error');
        const errorDescription = tokenParams.get('error_description');
        throw new Error(
          `Token exchange failed: ${error || 'no_access_token'} - ${errorDescription || responseText}`,
        );
      }

      return {
        access_token: accessToken,
        token_type: tokenType,
        expires_in: parseExpiresIn(expiresIn),
        refresh_token: refreshToken || undefined,
        scope: scope || undefined,
      } as OAuthTokenResponse;
    }
  }

  /**
   * Refresh an access token using a refresh token.
   *
   * @param config OAuth configuration
   * @param refreshToken The refresh token
   * @param tokenUrl The token endpoint URL
   * @param mcpServerUrl The MCP server URL to use as the resource parameter
   * @returns The new token response
   */
  async refreshAccessToken(
    config: MCPOAuthConfig,
    refreshToken: string,
    tokenUrl: string,
    mcpServerUrl?: string,
  ): Promise<OAuthTokenResponse> {
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: config.clientId!,
    });

    if (config.clientSecret) {
      params.append('client_secret', config.clientSecret);
    }

    if (config.scopes && config.scopes.length > 0) {
      params.append('scope', config.scopes.join(' '));
    }

    if (config.audiences && config.audiences.length > 0) {
      params.append('audience', config.audiences.join(' '));
    }

    // Add resource parameter for MCP OAuth spec compliance
    // Only add if we have an MCP server URL (indicates MCP OAuth flow, not standard OAuth)
    if (mcpServerUrl) {
      try {
        params.append(
          'resource',
          OAuthUtils.buildResourceParameter(mcpServerUrl),
        );
      } catch (error) {
        debugLogger.warn(
          `Could not add resource parameter: ${getErrorMessage(error)}`,
        );
      }
    }

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json, application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const responseText = await response.text();
    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      // Try to parse error from form-urlencoded response
      let errorMessage: string | null = null;
      try {
        const errorParams = new URLSearchParams(responseText);
        const error = errorParams.get('error');
        const errorDescription = errorParams.get('error_description');
        if (error) {
          errorMessage = `Token refresh failed: ${error} - ${errorDescription || 'No description'}`;
        }
      } catch {
        // Fall back to raw error
      }
      throw new Error(
        errorMessage ||
          `Token refresh failed: ${response.status} - ${responseText}`,
      );
    }

    // Log unexpected content types for debugging
    if (
      !contentType.includes('application/json') &&
      !contentType.includes('application/x-www-form-urlencoded')
    ) {
      debugLogger.warn(
        `Token refresh endpoint returned unexpected content-type: ${contentType}. ` +
          `Expected application/json or application/x-www-form-urlencoded. ` +
          `Will attempt to parse response.`,
      );
    }

    // Try to parse as JSON first, fall back to form-urlencoded
    try {
      return normalizeTokenResponse(
        JSON.parse(responseText) as OAuthTokenResponse,
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith('Invalid expires_in value')
      ) {
        throw error;
      }
      // Parse form-urlencoded response
      const tokenParams = new URLSearchParams(responseText);
      const accessToken = tokenParams.get('access_token');
      const tokenType = tokenParams.get('token_type') || 'Bearer';
      const expiresIn = tokenParams.get('expires_in');
      const refreshToken = tokenParams.get('refresh_token');
      const scope = tokenParams.get('scope');

      if (!accessToken) {
        // Check for error in response
        const error = tokenParams.get('error');
        const errorDescription = tokenParams.get('error_description');
        throw new Error(
          `Token refresh failed: ${error || 'unknown_error'} - ${errorDescription || responseText}`,
        );
      }

      return {
        access_token: accessToken,
        token_type: tokenType,
        expires_in: parseExpiresIn(expiresIn),
        refresh_token: refreshToken || undefined,
        scope: scope || undefined,
      } as OAuthTokenResponse;
    }
  }

  /**
   * Perform the full OAuth authorization code flow with PKCE.
   *
   * @param serverName The name of the MCP server
   * @param config OAuth configuration
   * @param mcpServerUrl Optional MCP server URL for OAuth discovery
   * @param messageHandler Optional handler for displaying user-facing messages
   * @returns The obtained OAuth token
   */
  async authenticate(
    serverName: string,
    config: MCPOAuthConfig,
    mcpServerUrl?: string,
    events?: EventEmitter,
  ): Promise<OAuthToken> {
    // Helper function to display messages through handler or fallback to debugLogger
    const displayMessage = (message: OAuthDisplayPayload) => {
      if (events) {
        events.emit(OAUTH_DISPLAY_MESSAGE_EVENT, message);
      } else {
        if (typeof message === 'string') {
          debugLogger.info(message);
        } else {
          debugLogger.info(
            `[${message.key}]${message.params ? ` ${JSON.stringify(message.params)}` : ''}`,
          );
        }
      }
    };

    // If no authorization URL is provided, try to discover OAuth configuration
    if (!config.authorizationUrl && mcpServerUrl) {
      debugLogger.debug(`Starting OAuth for MCP server "${serverName}"…
✓ No authorization URL; using OAuth discovery`);

      // First check if the server requires authentication via WWW-Authenticate header
      try {
        const headers: HeadersInit = OAuthUtils.isSSEEndpoint(mcpServerUrl)
          ? { Accept: 'text/event-stream' }
          : { Accept: 'application/json' };

        const response = await fetch(mcpServerUrl, {
          method: 'HEAD',
          headers,
        });

        if (response.status === 401 || response.status === 307) {
          const wwwAuthenticate = response.headers.get('www-authenticate');

          if (wwwAuthenticate) {
            const discoveredConfig =
              await OAuthUtils.discoverOAuthFromWWWAuthenticate(
                wwwAuthenticate,
              );
            if (discoveredConfig) {
              // Merge discovered config with existing config, preserving clientId and clientSecret
              config = {
                ...config,
                authorizationUrl: discoveredConfig.authorizationUrl,
                tokenUrl: discoveredConfig.tokenUrl,
                scopes: discoveredConfig.scopes || config.scopes || [],
                // Keep the registration endpoint found here, unless the user
                // set one: rediscovering it later from the authorization URL
                // alone loses an issuer path.
                registrationUrl:
                  config.registrationUrl ?? discoveredConfig.registrationUrl,
                // Preserve existing client credentials
                clientId: config.clientId,
                clientSecret: config.clientSecret,
              };
            }
          }
        }
      } catch (error) {
        debugLogger.debug(
          `Failed to check endpoint for authentication requirements: ${getErrorMessage(error)}`,
        );
      }

      // If we still don't have OAuth config, try the standard discovery
      if (!config.authorizationUrl) {
        const discoveredConfig =
          await this.discoverOAuthFromMCPServer(mcpServerUrl);
        if (discoveredConfig) {
          // Merge discovered config with existing config, preserving clientId and clientSecret
          config = {
            ...config,
            authorizationUrl: discoveredConfig.authorizationUrl,
            tokenUrl: discoveredConfig.tokenUrl,
            scopes: discoveredConfig.scopes || config.scopes || [],
            // A server that advertises no registration endpoint does not
            // unset the one the user configured.
            registrationUrl:
              discoveredConfig.registrationUrl ?? config.registrationUrl,
            // Preserve existing client credentials
            clientId: config.clientId,
            clientSecret: config.clientSecret,
          };
        } else {
          throw new Error(
            'Failed to discover OAuth configuration from MCP server',
          );
        }
      }
    }

    // If no client ID is provided, try dynamic client registration
    const registersDynamically = !config.clientId;
    let registrationUrl: string | undefined;
    if (registersDynamically) {
      registrationUrl = config.registrationUrl;

      // If no registration URL was previously discovered, try to discover it
      if (!registrationUrl) {
        // Extract server URL from authorization URL
        if (!config.authorizationUrl) {
          throw new Error(
            'Cannot perform dynamic registration without authorization URL',
          );
        }

        debugLogger.debug('→ Attempting dynamic client registration...');

        // The issuer may carry a path (e.g. /auth/v1): look for it along the
        // authorization URL's path before falling back to its origin.
        const authServerMetadata =
          await OAuthUtils.discoverAuthorizationServerMetadataForEndpoint(
            config.authorizationUrl,
          );

        if (!authServerMetadata) {
          throw new Error(
            'Failed to fetch authorization server metadata for client registration',
          );
        }
        registrationUrl = authServerMetadata.registration_endpoint;
      }

      if (!registrationUrl) {
        throw new Error(
          'No client ID provided and dynamic registration not supported',
        );
      }
    }

    // A configured redirect URI, or a configured client without one, keeps
    // the fixed port it was registered with. A registered client follows the
    // port actually bound, since the server compares the whole redirect URI.
    const fixedPort = config.redirectUri
      ? (loopbackPort(config.redirectUri) ?? OAUTH_REDIRECT_PORT)
      : registersDynamically
        ? undefined
        : OAUTH_REDIRECT_PORT;
    const storedClient =
      registersDynamically && fixedPort === undefined
        ? await this.readStoredLoopbackClient(serverName, config, mcpServerUrl)
        : undefined;

    // Generate PKCE parameters
    const pkceParams = this.generatePKCEParams();

    const listener = await this.startCallbackServer(
      pkceParams.state,
      fixedPort ??
        loopbackPort(storedClient?.redirectUri) ??
        OAUTH_REDIRECT_PORT,
      fixedPort === undefined,
    );

    let tokenResponse: OAuthTokenResponse;
    // Saved with the token only for a client registered here without a
    // secret, so a later sign-in on the same port can reuse it.
    let reusableRedirectUri: string | undefined;
    let reusedStoredClient = false;
    try {
      if (registersDynamically) {
        if (
          storedClient &&
          loopbackPort(storedClient.redirectUri) === listener.port
        ) {
          config = {
            ...config,
            clientId: storedClient.clientId,
            redirectUri: storedClient.redirectUri,
          };
          reusableRedirectUri = storedClient.redirectUri;
          reusedStoredClient = true;
          debugLogger.debug('✓ Reusing the client registered for this port');
        } else if (config.redirectUri) {
          const clientRegistration = await this.registerClient(
            registrationUrl!,
            config,
            config.redirectUri,
          );
          config = {
            ...config,
            clientId: clientRegistration.client_id,
            clientSecret:
              clientRegistration.client_secret ?? config.clientSecret,
          };
          debugLogger.debug('✓ Dynamic client registration successful');
        } else {
          const { registration, redirectUri } =
            await this.registerLoopbackClient(
              registrationUrl!,
              config,
              listener.port,
            );
          config = {
            ...config,
            clientId: registration.client_id,
            clientSecret: registration.client_secret ?? config.clientSecret,
            redirectUri,
          };
          if (!config.clientSecret) {
            reusableRedirectUri = redirectUri;
          }
          debugLogger.debug('✓ Dynamic client registration successful');
        }
      }

      // Validate configuration
      if (!config.clientId || !config.authorizationUrl || !config.tokenUrl) {
        throw new Error(
          'Missing required OAuth configuration after discovery and registration',
        );
      }

      // Build authorization URL
      const authUrl = this.buildAuthorizationUrl(
        config,
        pkceParams,
        mcpServerUrl,
      );

      displayMessage({
        key: 'If the browser does not open, copy and paste this URL into your browser:',
      });
      displayMessage({
        key: 'Make sure to copy the COMPLETE URL - it may wrap across multiple lines.',
      });
      if (events) {
        // UI consumers render the URL from this event (as a clickable OSC 8
        // hyperlink). Avoid also pushing the raw URL through displayMessage —
        // hard-wrapping it inside the message list breaks link detection.
        events.emit(OAUTH_AUTH_URL_EVENT, authUrl.toString());
      } else {
        displayMessage(`\n${authUrl.toString()}\n`);
      }

      // Open browser securely
      try {
        await openBrowserSecurely(authUrl);
      } catch (error) {
        debugLogger.warn(
          `Failed to open browser automatically: ${getErrorMessage(error)}`,
        );
      }

      // Wait for callback
      const { code } = await listener.response;
      listener.close();

      debugLogger.debug(
        '✓ Authorization code received, exchanging for tokens...',
      );

      // Exchange code for tokens
      tokenResponse = await this.exchangeCodeForToken(
        config,
        code,
        pkceParams.codeVerifier,
        mcpServerUrl,
      );
    } catch (error) {
      // The server may have dropped the stored client; register a new one
      // next time instead of failing the same way again.
      if (reusedStoredClient) {
        await this.forgetStoredLoopbackClient(serverName);
      }
      throw error;
    } finally {
      listener.close();
    }

    // Convert to our token format
    if (!tokenResponse.access_token) {
      throw new Error('No access token received from token endpoint');
    }

    const token: OAuthToken = {
      accessToken: tokenResponse.access_token,
      tokenType: tokenResponse.token_type || 'Bearer',
      refreshToken: tokenResponse.refresh_token,
      scope: tokenResponse.scope,
    };

    const expiresIn = parseExpiresIn(tokenResponse.expires_in);
    if (expiresIn !== undefined) {
      token.expiresAt = Date.now() + expiresIn * 1000;
    }

    // Save token
    try {
      await this.tokenStorage.saveToken(
        serverName,
        token,
        config.clientId,
        config.tokenUrl,
        mcpServerUrl,
        reusableRedirectUri,
      );
      debugLogger.debug('✓ Authentication successful! Token saved.');

      // Verify token was saved
      const savedToken = await this.tokenStorage.getCredentials(serverName);
      if (savedToken && savedToken.token && savedToken.token.accessToken) {
        // Avoid leaking token material; log a short SHA-256 fingerprint instead.
        const tokenFingerprint = crypto
          .createHash('sha256')
          .update(savedToken.token.accessToken)
          .digest('hex')
          .slice(0, 8);
        debugLogger.debug(
          `✓ Token verification successful (fingerprint: ${tokenFingerprint})`,
        );
      } else {
        debugLogger.error(
          'Token verification failed: token not found or invalid after save',
        );
      }
    } catch (saveError) {
      debugLogger.error(`Failed to save token: ${getErrorMessage(saveError)}`);
      throw saveError;
    }

    return token;
  }

  /**
   * Get a valid access token for an MCP server, refreshing if necessary.
   *
   * @param serverName The name of the MCP server
   * @param config OAuth configuration
   * @returns A valid access token or null if not authenticated
   */
  async getValidToken(
    serverName: string,
    config: MCPOAuthConfig,
  ): Promise<string | null> {
    debugLogger.debug(`Getting valid token for server: ${serverName}`);
    const credentials = await this.tokenStorage.getCredentials(serverName);

    if (!credentials) {
      debugLogger.debug(`No credentials found for server: ${serverName}`);
      return null;
    }

    const { token } = credentials;
    debugLogger.debug(
      `Found token for server: ${serverName}, expired: ${this.tokenStorage.isTokenExpired(token)}`,
    );

    // Check if token is expired
    if (!this.tokenStorage.isTokenExpired(token)) {
      debugLogger.debug(`Returning valid token for server: ${serverName}`);
      return token.accessToken;
    }

    // Try to refresh if we have a refresh token
    if (token.refreshToken && config.clientId && credentials.tokenUrl) {
      try {
        debugLogger.info(
          `Refreshing expired token for MCP server: ${serverName}`,
        );

        const newTokenResponse = await this.refreshAccessToken(
          config,
          token.refreshToken,
          credentials.tokenUrl,
          credentials.mcpServerUrl,
        );

        // Update stored token
        const newToken: OAuthToken = {
          accessToken: newTokenResponse.access_token,
          tokenType: newTokenResponse.token_type,
          refreshToken: newTokenResponse.refresh_token || token.refreshToken,
          scope: newTokenResponse.scope || token.scope,
        };

        const expiresIn = parseExpiresIn(newTokenResponse.expires_in);
        if (expiresIn !== undefined) {
          newToken.expiresAt = Date.now() + expiresIn * 1000;
        }

        await this.tokenStorage.saveToken(
          serverName,
          newToken,
          config.clientId,
          credentials.tokenUrl,
          credentials.mcpServerUrl,
          credentials.redirectUri,
        );

        return newToken.accessToken;
      } catch (error) {
        debugLogger.error(`Failed to refresh token: ${getErrorMessage(error)}`);
        // Remove invalid token
        await this.tokenStorage.deleteCredentials(serverName);
      }
    }

    return null;
  }
}
