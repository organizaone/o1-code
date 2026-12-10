/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { o1CodeUserAgent } from '../../providers/client-identity.js';
import {
  ORGANIZAONE_CLIENT_HEADERS,
  reachesOrganizaOne,
} from '../../providers/presets/organizaone.js';

/**
 * Where the gateway's `/v1/artifacts` lives and the key that opens it: the
 * same URL and key the session already sends its model requests to. Through
 * an o1-connect tunnel that is the loopback endpoint, which forwards any
 * path with the device's key swapped in, as it does for `/v1/key`.
 */
export interface GatewayEndpoint {
  baseUrl: string;
  apiKey: string;
}

/** The session's gateway, or undefined when its model does not go through one. */
export function resolveGatewayEndpoint(
  generator:
    | {
        baseUrl?: string;
        apiKey?: string;
        connection?: string;
        model?: string;
      }
    | undefined,
): GatewayEndpoint | undefined {
  if (!generator || !reachesOrganizaOne(generator)) return undefined;
  const baseUrl = generator.baseUrl?.trim();
  const apiKey = generator.apiKey?.trim();
  if (!baseUrl || !apiKey) return undefined;
  return { baseUrl, apiKey };
}

export type FetchLike = (
  input: string,
  init: RequestInit & { signal?: AbortSignal },
) => Promise<Response>;

export interface GatewayRequestDeps {
  fetch?: FetchLike;
  clientVersion?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** A published artifact as `PUT /v1/artifacts/{client_id}` answers it. */
export interface GatewayArtifact {
  id: string;
  clientId: string;
  url: string;
  version?: number;
  bytes?: number;
  expiresAt?: string;
  unchanged: boolean;
}

/** One entry of `GET /v1/artifacts`. */
export interface GatewayArtifactListing {
  id: string;
  clientId: string;
  title: string;
  url: string;
  sessionId?: string;
  bytes?: number;
  version?: number;
  updatedAt?: string;
  expiresAt?: string;
}

/**
 * A request the gateway refused or never answered. `status` is undefined for
 * a network failure or a timeout; `code` is the OpenAI-style error code.
 */
export class GatewayArtifactError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'GatewayArtifactError';
  }
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_ERROR_MESSAGE = 160;

/** `/v1/artifacts…` beside the base URL, whether it was written with `/v1` or not. */
export function gatewayArtifactsUrl(baseUrl: string, suffix = ''): string {
  return `${baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '')}/v1/artifacts${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

/** Only an http(s) address is handed to the browser or the model. */
function webUrl(value: unknown): string | undefined {
  const raw = str(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

/** One line, no control characters, short: safe to show and to log. */
export function oneLine(text: string, max = MAX_ERROR_MESSAGE): string {
  const flat = text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ');
  const trimmed = flat.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

async function request(
  endpoint: GatewayEndpoint,
  url: string,
  init: { method: string; body?: string },
  deps: GatewayRequestDeps,
): Promise<{ status: number; body: unknown }> {
  const timeout = AbortSignal.timeout(deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = deps.signal
    ? AbortSignal.any([deps.signal, timeout])
    : timeout;
  let response: Response;
  try {
    response = await (deps.fetch ?? fetch)(url, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${endpoint.apiKey}`,
        'User-Agent': o1CodeUserAgent(deps.clientVersion),
        ...ORGANIZAONE_CLIENT_HEADERS,
        ...(init.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      ...(init.body !== undefined ? { body: init.body } : {}),
      redirect: 'error',
      signal,
    });
  } catch (error) {
    // The caller's cancel stays a cancel; everything else is "no answer".
    if (deps.signal?.aborted) throw error;
    throw new GatewayArtifactError(
      timeout.aborted
        ? 'the gateway did not answer in time'
        : 'the gateway could not be reached',
    );
  }
  let body: unknown;
  const text = await response.text().catch(() => '');
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  return { status: response.status, body };
}

function errorFrom(status: number, body: unknown): GatewayArtifactError {
  const error = isRecord(body) && isRecord(body['error']) ? body['error'] : {};
  const message = str(error['message']);
  return new GatewayArtifactError(
    message ? oneLine(message) : `HTTP ${status}`,
    status,
    str(error['code']),
  );
}

/**
 * Publishes or republishes one artifact. The same `clientId` keeps the same
 * id and address and renews the expiry. Never logs the document.
 */
export async function putGatewayArtifact(
  endpoint: GatewayEndpoint,
  artifact: {
    clientId: string;
    title: string;
    sessionId: string;
    html: string;
  },
  deps: GatewayRequestDeps = {},
): Promise<GatewayArtifact> {
  const { status, body } = await request(
    endpoint,
    gatewayArtifactsUrl(
      endpoint.baseUrl,
      `/${encodeURIComponent(artifact.clientId)}`,
    ),
    {
      method: 'PUT',
      body: JSON.stringify({
        title: artifact.title.slice(0, 200),
        session_id: artifact.sessionId.slice(0, 128),
        html: artifact.html,
      }),
    },
    deps,
  );
  if (status !== 200 && status !== 201) throw errorFrom(status, body);
  const url = isRecord(body) ? webUrl(body['url']) : undefined;
  const id = isRecord(body) ? str(body['id']) : undefined;
  if (!isRecord(body) || !url || !id) {
    throw new GatewayArtifactError(
      'the gateway answered without an artifact address',
      status,
    );
  }
  const version = num(body['version']);
  const bytes = num(body['bytes']);
  const expiresAt = str(body['expires_at']);
  return {
    id,
    clientId: str(body['client_id']) ?? artifact.clientId,
    url,
    ...(version !== undefined ? { version } : {}),
    ...(bytes !== undefined ? { bytes } : {}),
    ...(expiresAt ? { expiresAt } : {}),
    unchanged: body['unchanged'] === true,
  };
}

/** Deletes every artifact of one session. Resolves with how many went. */
export async function deleteGatewaySessionArtifacts(
  endpoint: GatewayEndpoint,
  sessionId: string,
  deps: GatewayRequestDeps = {},
): Promise<number> {
  const query = new URLSearchParams({ session_id: sessionId }).toString();
  const { status, body } = await request(
    endpoint,
    gatewayArtifactsUrl(endpoint.baseUrl, `?${query}`),
    { method: 'DELETE' },
    deps,
  );
  if (status < 200 || status >= 300) throw errorFrom(status, body);
  return isRecord(body) ? (num(body['deleted']) ?? 0) : 0;
}

/** The account's artifacts, most recent first. */
export async function listGatewayArtifacts(
  endpoint: GatewayEndpoint,
  deps: GatewayRequestDeps = {},
): Promise<GatewayArtifactListing[]> {
  const { status, body } = await request(
    endpoint,
    gatewayArtifactsUrl(endpoint.baseUrl),
    { method: 'GET' },
    deps,
  );
  if (status < 200 || status >= 300) throw errorFrom(status, body);
  const data =
    isRecord(body) && Array.isArray(body['data']) ? body['data'] : [];
  const out: GatewayArtifactListing[] = [];
  for (const entry of data) {
    if (!isRecord(entry)) continue;
    const id = str(entry['id']);
    const url = webUrl(entry['url']);
    if (!id || !url) continue;
    const sessionId = str(entry['session_id']);
    const bytes = num(entry['bytes']);
    const version = num(entry['version']);
    const updatedAt = str(entry['updated_at']);
    const expiresAt = str(entry['expires_at']);
    out.push({
      id,
      clientId: str(entry['client_id']) ?? id,
      title: oneLine(str(entry['title']) ?? id, 200),
      url,
      ...(sessionId ? { sessionId } : {}),
      ...(bytes !== undefined ? { bytes } : {}),
      ...(version !== undefined ? { version } : {}),
      ...(updatedAt ? { updatedAt } : {}),
      ...(expiresAt ? { expiresAt } : {}),
    });
  }
  return out;
}
