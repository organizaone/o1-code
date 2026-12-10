/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  KeyArtifacts,
  KeyInfo,
} from '../../providers/organizaone-limits.js';
import { GatewayPublisher } from './gateway-publisher.js';
import { LocalPublisher } from './local-publisher.js';
import type { FetchLike, GatewayEndpoint } from './gateway-client.js';

const endpoint: GatewayEndpoint = {
  baseUrl: 'https://api.organizaone.com/v1',
  apiKey: 'device-key',
};

const input = {
  id: 'abcdef0123456789',
  title: 'Release notes',
  html: '<!doctype html><html><body>secret page</body></html>',
};

const enabled: KeyArtifacts = {
  enabled: true,
  maxBytes: 5_242_880,
  days: 30,
};

function keyInfo(artifacts: KeyArtifacts | undefined): KeyInfo {
  return {
    scopes: [],
    plan: null,
    own: null,
    remote: null,
    ...(artifacts ? { artifacts } : {}),
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const published = {
  id: 'a_0123456789abcdefghijkl',
  client_id: input.id,
  url: 'https://chat.organizaone.com/a/a_0123456789abcdefghijkl',
  version: 1,
  bytes: 52,
  expires_at: '2027-01-09T14:00:00.000Z',
  unchanged: false,
};

describe('GatewayPublisher', () => {
  let outDir: string;
  let fetchMock: ReturnType<typeof vi.fn<FetchLike>>;
  let fetchKeyInfo: ReturnType<
    typeof vi.fn<(...args: unknown[]) => Promise<KeyInfo | null>>
  >;

  const make = (
    options: {
      mode?: 'auto' | 'forced';
      endpoint?: GatewayEndpoint | undefined;
      artifacts?: KeyArtifacts | undefined;
      info?: KeyInfo | null;
    } = {},
  ) => {
    fetchKeyInfo.mockResolvedValue(
      options.info !== undefined
        ? options.info
        : keyInfo('artifacts' in options ? options.artifacts : enabled),
    );
    return new GatewayPublisher({
      mode: options.mode ?? 'auto',
      endpoint: () => ('endpoint' in options ? options.endpoint : endpoint),
      sessionId: () => 'session-1',
      clientVersion: '1.2.3',
      fetch: fetchMock,
      fetchKeyInfo: fetchKeyInfo as never,
      local: new LocalPublisher(outDir),
    });
  };

  beforeEach(async () => {
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-code-gw-pub-'));
    fetchMock = vi.fn<FetchLike>(async () => json(201, published));
    fetchKeyInfo = vi.fn();
  });

  afterEach(async () => {
    await fs.rm(outDir, { recursive: true, force: true });
  });

  it('publishes with PUT /v1/artifacts/{id} and returns the gateway address', async () => {
    const publisher = make();
    const result = await publisher.publish(input);

    expect(result).toEqual({
      id: input.id,
      url: published.url,
      destination: 'gateway',
      expiresAt: published.expires_at,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://api.organizaone.com/v1/artifacts/abcdef0123456789',
    );
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer device-key',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'Release notes',
      session_id: 'session-1',
      html: input.html,
    });
    // Nothing is written locally when the gateway took the page.
    await expect(fs.readdir(outDir)).resolves.toEqual([]);
  });

  it('keeps the address of an unchanged republication', async () => {
    fetchMock.mockResolvedValue(json(200, { ...published, unchanged: true }));
    const result = await make().publish(input);
    expect(result.url).toBe(published.url);
    expect(result.destination).toBe('gateway');
    expect(result.notice).toBeUndefined();
  });

  it('asks /v1/key once for the confirmation and the publish that follows', async () => {
    const publisher = make();
    await expect(publisher.resolveDestination()).resolves.toEqual({
      kind: 'gateway',
      retentionDays: 30,
    });
    await publisher.publish(input);
    expect(fetchKeyInfo).toHaveBeenCalledTimes(1);
    expect(fetchKeyInfo.mock.calls[0]![0]).toMatchObject({
      baseUrl: endpoint.baseUrl,
      apiKey: endpoint.apiKey,
    });
  });

  it('keeps a page local when the person approved a local publish', async () => {
    const result = await make().publish({ ...input, localOnly: true });
    expect(result.destination).toBe('local');
    expect(result.notice).toBeUndefined();
    expect(fetchKeyInfo).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('goes local silently when the session has no gateway', async () => {
    const publisher = make({ endpoint: undefined });
    await expect(publisher.resolveDestination()).resolves.toEqual({
      kind: 'local',
    });
    const result = await publisher.publish(input);
    expect(result.destination).toBe('local');
    expect(result.notice).toBeUndefined();
    expect(result.url.startsWith('file:')).toBe(true);
    expect(fetchKeyInfo).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the gateway predates artifacts', undefined],
    ['the plan does not include them', { enabled: false }],
  ])('goes local silently when %s', async (_label, artifacts) => {
    const result = await make({ artifacts }).publish(input);
    expect(result.destination).toBe('local');
    expect(result.notice).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('goes local silently when /v1/key gives no answer', async () => {
    const result = await make({ info: null }).publish(input);
    expect(result.destination).toBe('local');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not send a page above max_bytes, and says why', async () => {
    const result = await make({
      artifacts: { enabled: true, maxBytes: 10 },
    }).publish(input);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.destination).toBe('local');
    expect(result.notice).toMatch(/larger than the gateway accepts/);
    expect(result.notice).toMatch(/saved locally/);
    const saved = await fs.readFile(result.filePath!, 'utf8');
    expect(saved).toBe(input.html);
  });

  it.each([
    [403, 'plan_artifacts', /plan does not include artifacts/],
    [403, 'artifacts_disabled', /turned off on this gateway/],
    [413, 'artifact_too_large', /larger than the gateway accepts/],
    [429, 'artifact_limit', /limit of the plan reached \(daily limit\)/],
    [503, 'artifact_store', /could not store the artifact/],
    [401, 'invalid_api_key', /did not accept this device key/],
    [400, 'invalid_request', /HTTP 400/],
  ])('saves locally after HTTP %i %s, once', async (status, code, message) => {
    fetchMock.mockResolvedValue(
      json(status, {
        error: { message: 'daily limit', type: 'x', code },
      }),
    );
    const result = await make().publish(input);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.destination).toBe('local');
    expect(result.notice).toMatch(message);
    expect(result.notice).toMatch(/saved locally\.$/);
    expect(result.notice).not.toContain('\n');
    await expect(fs.readFile(result.filePath!, 'utf8')).resolves.toBe(
      input.html,
    );
  });

  it('saves locally when the gateway cannot be reached, once', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const result = await make().publish(input);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.destination).toBe('local');
    expect(result.notice).toBe(
      'Could not reach the gateway (the gateway could not be reached); saved locally.',
    );
  });

  it('saves locally when the answer carries no web address', async () => {
    fetchMock.mockResolvedValue(
      json(201, { ...published, url: 'javascript:alert(1)' }),
    );
    const result = await make().publish(input);
    expect(result.destination).toBe('local');
    expect(result.notice).toMatch(/saved locally/);
  });

  it('asks /v1/key again after a failure', async () => {
    fetchMock.mockResolvedValueOnce(json(503, {}));
    const publisher = make();
    await publisher.publish(input);
    await publisher.publish(input);
    expect(fetchKeyInfo).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('propagates a cancel instead of saving locally', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    });
    await expect(make().publish(input, controller.signal)).rejects.toThrow(
      /aborted/,
    );
    await expect(fs.readdir(outDir)).resolves.toEqual([]);
  });

  describe('forced by artifact.publisher: "gateway"', () => {
    it('says why when the session has no gateway', async () => {
      const result = await make({
        mode: 'forced',
        endpoint: undefined,
      }).publish(input);
      expect(result.destination).toBe('local');
      expect(result.notice).toMatch(/not connected to an o1-gateway/);
    });

    it('says why when the account has no artifacts', async () => {
      const result = await make({
        mode: 'forced',
        artifacts: { enabled: false },
      }).publish(input);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.notice).toMatch(/does not offer artifacts/);
    });

    it('still tries a gateway that did not describe itself', async () => {
      const result = await make({ mode: 'forced', info: null }).publish(input);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.destination).toBe('gateway');
    });
  });
});
