/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import type { Config } from '../../config/config.js';
import type { ArtifactHostConfig } from './publisher.js';
import { createArtifactPublisher } from './create-publisher.js';
import { LocalPublisher } from './local-publisher.js';
import { HostPublisher } from './host-publisher.js';
import { OssPublisher } from './oss-publisher.js';
import { GatewayPublisher } from './gateway-publisher.js';

const cfg = (
  kind: 'local' | 'host' | 'oss' | 'gateway' | undefined,
  host?: ArtifactHostConfig,
): Config =>
  ({
    getArtifactPublisherKind: () => kind,
    getCliVersion: () => '1.0.0',
    getSessionId: () => 'session-1',
    getContentGeneratorConfig: () => ({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'k',
    }),
    getArtifactHostConfig: () => host,
    getArtifactOssConfig: () => ({
      bucket: 'artifact-bucket',
      endpoint: 'oss-cn-hangzhou.aliyuncs.com',
    }),
  }) as unknown as Config;

describe('createArtifactPublisher', () => {
  it('returns LocalPublisher for the local kind', () => {
    expect(createArtifactPublisher(cfg('local'))).toBeInstanceOf(
      LocalPublisher,
    );
  });

  it('returns HostPublisher for the host kind', () => {
    const pub = createArtifactPublisher(
      cfg('host', {
        uploadCommand: 'up {file}',
        urlTemplate: 'https://h/{key}',
      }),
    );
    expect(pub).toBeInstanceOf(HostPublisher);
  });

  it('returns HostPublisher even when host config is missing (defers to publish-time error)', () => {
    expect(createArtifactPublisher(cfg('host'))).toBeInstanceOf(HostPublisher);
  });

  it('returns OssPublisher for the oss kind', () => {
    expect(createArtifactPublisher(cfg('oss'))).toBeInstanceOf(OssPublisher);
  });

  it('lets the gateway publisher decide when nothing is configured', async () => {
    const pub = createArtifactPublisher(cfg(undefined));
    expect(pub).toBeInstanceOf(GatewayPublisher);
    // A model that does not go through a gateway publishes locally.
    await expect(pub.resolveDestination!()).resolves.toEqual({
      kind: 'local',
    });
  });

  it('returns GatewayPublisher for the gateway kind', () => {
    expect(createArtifactPublisher(cfg('gateway'))).toBeInstanceOf(
      GatewayPublisher,
    );
  });

  it('keeps an explicit local choice local', () => {
    expect(createArtifactPublisher(cfg('local'))).not.toBeInstanceOf(
      GatewayPublisher,
    );
  });

  it('rejects unknown publisher kinds', () => {
    const config = {
      getArtifactPublisherKind: () => 's3',
    } as unknown as Config;

    expect(() => createArtifactPublisher(config)).toThrow(
      /unknown artifact publisher kind/i,
    );
  });
});
