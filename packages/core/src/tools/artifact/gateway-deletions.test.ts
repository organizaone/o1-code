/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FetchLike } from './gateway-client.js';
import {
  deleteGatewayArtifactsForSession,
  flushGatewayArtifactDeletions,
  flushGatewayArtifactDeletionsFor,
  queueGatewayArtifactDeletion,
  queueGatewayArtifactDeletions,
} from './gateway-deletions.js';

const gateway = {
  baseUrl: 'https://api.organizaone.com',
  apiKey: 'device-key',
  model: 'some-model',
};
const endpoint = { baseUrl: gateway.baseUrl, apiKey: gateway.apiKey };

function deleted(n: number): Response {
  return new Response(JSON.stringify({ deleted: n }), { status: 200 });
}

describe('gateway artifact deletions', () => {
  let dir: string;
  let fetchMock: ReturnType<typeof vi.fn<FetchLike>>;

  const queueFile = () => path.join(dir, 'gateway-artifact-deletions.json');
  const queued = async (): Promise<string[]> => {
    try {
      const entries = JSON.parse(
        await fs.readFile(queueFile(), 'utf8'),
      ) as Array<{ sessionId: string }>;
      return entries.map((entry) => entry.sessionId);
    } catch {
      return [];
    }
  };

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-code-gw-del-'));
    fetchMock = vi.fn<FetchLike>(async () => deleted(1));
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('deletes a session’s artifacts with DELETE /v1/artifacts?session_id=', async () => {
    await deleteGatewayArtifactsForSession(gateway, 'session-1', {
      dir,
      fetch: fetchMock,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://api.organizaone.com/v1/artifacts?session_id=session-1',
    );
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer device-key',
    );
    expect(await queued()).toEqual([]);
  });

  it('never rejects, and keeps the session for later when the gateway does not answer', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(
      deleteGatewayArtifactsForSession(gateway, 'session-1', {
        dir,
        fetch: fetchMock,
      }),
    ).resolves.toBeUndefined();
    expect(await queued()).toEqual(['session-1']);
  });

  it('drops a session the gateway answered for, even with an error', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));
    await deleteGatewayArtifactsForSession(gateway, 'session-1', {
      dir,
      fetch: fetchMock,
    });
    expect(await queued()).toEqual([]);
  });

  it('leaves a session alone when no gateway is at hand', async () => {
    await deleteGatewayArtifactsForSession(
      { baseUrl: 'https://api.example.com', apiKey: 'k' },
      'session-1',
      { dir, fetch: fetchMock },
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await queued()).toEqual([]);
  });

  it('keeps every session of concurrent queue calls', async () => {
    await Promise.all(
      ['s1', 's2', 's3', 's4', 's5'].map((id) =>
        queueGatewayArtifactDeletion(id, { dir }),
      ),
    );
    expect((await queued()).sort()).toEqual(['s1', 's2', 's3', 's4', 's5']);
  });

  it('queues a batch at once', async () => {
    await queueGatewayArtifactDeletions(['a', 'b'], { dir });
    expect(await queued()).toEqual(['a', 'b']);
  });

  it('keeps a session queued while a flush runs', async () => {
    await queueGatewayArtifactDeletion('old-1', { dir });
    fetchMock.mockImplementation(async () => {
      await queueGatewayArtifactDeletion('new-1', { dir });
      return deleted(1);
    });
    await flushGatewayArtifactDeletions(endpoint, { dir, fetch: fetchMock });
    expect(await queued()).toEqual(['new-1']);
  });

  it('takes over a stale lock', async () => {
    const lock = `${queueFile()}.lock`;
    await fs.writeFile(lock, '');
    const old = new Date(Date.now() - 60_000);
    await fs.utimes(lock, old, old);
    await queueGatewayArtifactDeletion('s1', { dir });
    expect(await queued()).toEqual(['s1']);
  });

  it('sends queued sessions along with the next deletion', async () => {
    await queueGatewayArtifactDeletion('old-1', { dir });
    await queueGatewayArtifactDeletion('old-2', { dir });
    await deleteGatewayArtifactsForSession(gateway, 'session-1', {
      dir,
      fetch: fetchMock,
    });
    const ids = fetchMock.mock.calls.map(([url]) =>
      new URL(url).searchParams.get('session_id'),
    );
    expect(ids).toEqual(['session-1', 'old-1', 'old-2']);
    expect(await queued()).toEqual([]);
  });

  it('keeps what the gateway did not answer for, and stops there', async () => {
    await queueGatewayArtifactDeletion('old-1', { dir });
    await queueGatewayArtifactDeletion('old-2', { dir });
    fetchMock
      .mockResolvedValueOnce(deleted(2))
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    await flushGatewayArtifactDeletions(endpoint, { dir, fetch: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await queued()).toEqual(['old-2']);
  });

  it('drops entries older than the gateway’s own expiry', async () => {
    const day = 24 * 60 * 60 * 1000;
    await queueGatewayArtifactDeletion('ancient', { dir, now: () => 0 });
    await flushGatewayArtifactDeletions(endpoint, {
      dir,
      fetch: fetchMock,
      now: () => 40 * day,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await queued()).toEqual([]);
  });

  it('queues a session once', async () => {
    await queueGatewayArtifactDeletion('session-1', { dir });
    await queueGatewayArtifactDeletion('session-1', { dir });
    expect(await queued()).toEqual(['session-1']);
  });

  it('flushes only when the session goes through a gateway', async () => {
    await queueGatewayArtifactDeletion('old-1', { dir });
    await flushGatewayArtifactDeletionsFor(
      { baseUrl: 'https://api.example.com', apiKey: 'k' },
      { dir, fetch: fetchMock },
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await flushGatewayArtifactDeletionsFor(gateway, { dir, fetch: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await queued()).toEqual([]);
  });
});
