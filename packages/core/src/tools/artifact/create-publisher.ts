/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '../../config/config.js';
import type { ArtifactPublisher } from './publisher.js';
import { LocalPublisher } from './local-publisher.js';
import { HostPublisher } from './host-publisher.js';
import { OssPublisher } from './oss-publisher.js';
import { GatewayPublisher } from './gateway-publisher.js';
import { resolveGatewayEndpoint } from './gateway-client.js';
import { flushGatewayArtifactDeletions } from './gateway-deletions.js';

/**
 * Selects the artifact publisher from config: `oss` (native Aliyun OSS),
 * `host` (upload via a user command), `local` (file:// on disk) or
 * `gateway` (the person's o1-gateway account). Unset, the gateway publisher
 * decides at publish time and goes local when the session's gateway does
 * not offer artifacts. A misconfigured `host`/`oss` selection still
 * returns the publisher, which throws an actionable error at publish time
 * rather than silently falling back.
 */
export function createArtifactPublisher(config: Config): ArtifactPublisher {
  const kind = config.getArtifactPublisherKind();
  switch (kind) {
    case undefined:
    case 'gateway':
      return createGatewayPublisher(config, kind ? 'forced' : 'auto');
    case 'host':
      return new HostPublisher(
        config.getArtifactHostConfig() ?? {
          uploadCommand: '',
          urlTemplate: '',
        },
      );
    case 'oss':
      return new OssPublisher(
        config.getArtifactOssConfig() ?? { bucket: '', endpoint: '' },
      );
    case 'local':
      return new LocalPublisher();
    default: {
      const unknown: never = kind;
      throw new Error(`Unknown artifact publisher kind: ${unknown}`);
    }
  }
}

function createGatewayPublisher(
  config: Config,
  mode: 'auto' | 'forced',
): GatewayPublisher {
  const clientVersion = config.getCliVersion();
  return new GatewayPublisher({
    mode,
    endpoint: () => resolveGatewayEndpoint(config.getContentGeneratorConfig()),
    sessionId: () => config.getSessionId(),
    ...(clientVersion ? { clientVersion } : {}),
    onGatewayReached: (endpoint) => {
      void flushGatewayArtifactDeletions(endpoint, {
        ...(clientVersion ? { clientVersion } : {}),
      }).catch(() => undefined);
    },
  });
}
