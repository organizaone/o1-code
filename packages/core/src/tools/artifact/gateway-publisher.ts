/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
  fetchKeyInfo as fetchKeyInfoFromProxy,
  type KeyArtifacts,
} from '../../providers/organizaone-limits.js';
import { createDebugLogger } from '../../utils/debugLogger.js';
import { byteLength } from './html.js';
import { LocalPublisher } from './local-publisher.js';
import {
  GatewayArtifactError,
  oneLine,
  putGatewayArtifact,
  type FetchLike,
  type GatewayEndpoint,
} from './gateway-client.js';
import type {
  ArtifactDestination,
  ArtifactPublisher,
  PublishArtifactInput,
  PublishedArtifact,
} from './publisher.js';

const debugLogger = createDebugLogger('artifact');

/** The gateway keeps an artifact this long after its last publication, unless it says otherwise. */
export const DEFAULT_GATEWAY_RETENTION_DAYS = 30;

/** How long one `/v1/key` answer decides the destination: confirm and publish share it. */
const RESOLUTION_TTL_MS = 60_000;

export interface GatewayPublisherOptions {
  /**
   * `auto`: the gateway only when the session's model goes through one that
   * announces `artifacts.enabled`; otherwise local, silently. `forced`
   * (`artifact.publisher: "gateway"`): always try, and say why when it
   * ends up local.
   */
  mode: 'auto' | 'forced';
  /** The session's gateway now; read on every publish, since /model may change it. */
  endpoint(): GatewayEndpoint | undefined;
  sessionId(): string;
  clientVersion?: string;
  fetchKeyInfo?: typeof fetchKeyInfoFromProxy;
  fetch?: FetchLike;
  /** Where the page goes when the gateway is not used or fails. */
  local?: ArtifactPublisher;
  /** Called after a publish reached the gateway, e.g. to flush queued deletions. */
  onGatewayReached?(endpoint: GatewayEndpoint): void;
  now?(): number;
}

type Resolution =
  | {
      kind: 'gateway';
      endpoint: GatewayEndpoint;
      artifacts: KeyArtifacts | undefined;
    }
  | { kind: 'local'; reason?: string };

/**
 * Publishes to the person's account on the o1-gateway (`PUT
 * /v1/artifacts/{id}`), private to them, kept for 30 days after the last
 * publication. A page the gateway will not take is never lost: it is saved
 * with the local publisher instead, with one line saying why.
 */
export class GatewayPublisher implements ArtifactPublisher {
  readonly kind = 'gateway';

  private readonly local: ArtifactPublisher;
  private cached?: { at: number; key: string; resolution: Resolution };

  constructor(private readonly options: GatewayPublisherOptions) {
    this.local = options.local ?? new LocalPublisher();
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private async resolve(signal?: AbortSignal): Promise<Resolution> {
    const endpoint = this.options.endpoint();
    if (!endpoint) {
      return this.options.mode === 'forced'
        ? {
            kind: 'local',
            reason:
              'The session is not connected to an o1-gateway; saved locally.',
          }
        : { kind: 'local' };
    }
    const key = `${endpoint.baseUrl}\n${endpoint.apiKey}`;
    if (
      this.cached &&
      this.cached.key === key &&
      this.now() - this.cached.at < RESOLUTION_TTL_MS
    ) {
      return this.cached.resolution;
    }
    const info = await (this.options.fetchKeyInfo ?? fetchKeyInfoFromProxy)({
      baseUrl: endpoint.baseUrl,
      apiKey: endpoint.apiKey,
      ...(this.options.clientVersion
        ? { clientVersion: this.options.clientVersion }
        : {}),
      ...(signal ? { signal } : {}),
    });
    if (signal?.aborted) throw signal.reason ?? new Error('aborted');
    const artifacts = info?.artifacts;
    let resolution: Resolution;
    if (artifacts?.enabled) {
      resolution = { kind: 'gateway', endpoint, artifacts };
    } else if (this.options.mode === 'auto') {
      resolution = { kind: 'local' };
    } else if (artifacts) {
      resolution = {
        kind: 'local',
        reason:
          'The gateway does not offer artifacts to this account; saved locally.',
      };
    } else {
      // A forced gateway that did not describe itself is still tried: its
      // own answer says why if it refuses.
      resolution = { kind: 'gateway', endpoint, artifacts: undefined };
    }
    this.cached = { at: this.now(), key, resolution };
    return resolution;
  }

  async resolveDestination(signal?: AbortSignal): Promise<ArtifactDestination> {
    const resolution = await this.resolve(signal);
    if (resolution.kind === 'local') return { kind: 'local' };
    return {
      kind: 'gateway',
      retentionDays:
        resolution.artifacts?.days ?? DEFAULT_GATEWAY_RETENTION_DAYS,
    };
  }

  private async publishLocally(
    input: PublishArtifactInput,
    signal: AbortSignal | undefined,
    notice: string | undefined,
  ): Promise<PublishedArtifact> {
    const published = await this.local.publish(input, signal);
    return {
      ...published,
      destination: 'local',
      ...(notice ? { notice } : {}),
    };
  }

  async publish(
    input: PublishArtifactInput,
    signal?: AbortSignal,
  ): Promise<PublishedArtifact> {
    if (input.localOnly) return this.publishLocally(input, signal, undefined);
    const resolution = await this.resolve(signal);
    if (resolution.kind === 'local') {
      return this.publishLocally(input, signal, resolution.reason);
    }
    const maxBytes = resolution.artifacts?.maxBytes;
    const bytes = byteLength(input.html);
    if (maxBytes !== undefined && bytes > maxBytes) {
      return this.publishLocally(
        input,
        signal,
        `The page is larger than the gateway accepts (${bytes} > ${maxBytes} bytes); saved locally.`,
      );
    }
    try {
      const published = await putGatewayArtifact(
        resolution.endpoint,
        {
          clientId: input.id,
          title: input.title,
          sessionId: this.options.sessionId(),
          html: input.html,
        },
        {
          ...(this.options.fetch ? { fetch: this.options.fetch } : {}),
          ...(this.options.clientVersion
            ? { clientVersion: this.options.clientVersion }
            : {}),
          ...(signal ? { signal } : {}),
        },
      );
      try {
        this.options.onGatewayReached?.(resolution.endpoint);
      } catch {
        // Housekeeping after a publish never fails it.
      }
      return {
        id: input.id,
        url: published.url,
        destination: 'gateway',
        ...(published.expiresAt ? { expiresAt: published.expiresAt } : {}),
      };
    } catch (error) {
      if (signal?.aborted) throw error;
      // One answer is enough: the next publish asks /v1/key again.
      this.cached = undefined;
      const reason = describeGatewayFailure(error);
      debugLogger.warn(`Artifact not published to the gateway: ${reason}`);
      return this.publishLocally(input, signal, reason);
    }
  }
}

/** One line for the user, ending in what happened to the page. */
export function describeGatewayFailure(error: unknown): string {
  if (!(error instanceof GatewayArtifactError)) {
    return 'Could not publish to the gateway; saved locally.';
  }
  const detail = error.message;
  switch (error.status) {
    case undefined:
      return `Could not reach the gateway (${detail}); saved locally.`;
    case 401:
      return 'The gateway did not accept this device key; saved locally.';
    case 403:
      return error.code === 'artifacts_disabled'
        ? 'Artifacts are turned off on this gateway; saved locally.'
        : 'The current plan does not include artifacts; saved locally.';
    case 413:
      return 'The page is larger than the gateway accepts; saved locally.';
    case 429:
      return `Artifact limit of the plan reached (${oneLine(detail)}); saved locally.`;
    case 503:
      return 'The gateway could not store the artifact right now; saved locally.';
    default:
      return `The gateway refused the artifact (HTTP ${error.status}: ${oneLine(detail)}); saved locally.`;
  }
}
