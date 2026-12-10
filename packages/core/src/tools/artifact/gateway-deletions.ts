/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Storage } from '../../config/storage.js';
import { createDebugLogger } from '../../utils/debugLogger.js';
import {
  deleteGatewaySessionArtifacts,
  GatewayArtifactError,
  resolveGatewayEndpoint,
  type FetchLike,
  type GatewayEndpoint,
} from './gateway-client.js';

const debugLogger = createDebugLogger('artifact');

/**
 * Sessions deleted where no gateway key was at hand (the Web Shell daemon,
 * the sessions panel): the next process that has one asks the gateway to
 * drop their artifacts. Past the gateway's own 30-day expiry an entry is
 * pointless, so it goes.
 */
const QUEUE_FILE = 'gateway-artifact-deletions.json';
const MAX_ENTRIES = 500;
const MAX_AGE_MS = 31 * 24 * 60 * 60 * 1000;

interface QueueEntry {
  sessionId: string;
  queuedAt: number;
}

export interface GatewayDeletionDeps {
  fetch?: FetchLike;
  clientVersion?: string;
  /** Directory of the queue file; defaults to the global o1-code directory. */
  dir?: string;
  now?(): number;
}

/**
 * Undefined in a test run that names no directory: session deletions in
 * unrelated tests must not write to the developer's real home.
 */
function queuePath(dir?: string): string | undefined {
  if (dir) return path.join(dir, QUEUE_FILE);
  if (process.env['VITEST']) return undefined;
  return path.join(Storage.getGlobalO1CodeDir(), QUEUE_FILE);
}

async function readQueue(file: string): Promise<QueueEntry[]> {
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is QueueEntry =>
        entry !== null &&
        typeof entry === 'object' &&
        typeof (entry as QueueEntry).sessionId === 'string' &&
        typeof (entry as QueueEntry).queuedAt === 'number',
    );
  } catch {
    return [];
  }
}

async function writeQueue(file: string, entries: QueueEntry[]): Promise<void> {
  if (entries.length === 0) {
    await fs.rm(file, { force: true });
    return;
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(entries), {
    encoding: 'utf8',
    mode: 0o600,
  });
  await fs.rename(temp, file);
}

function fresh(entries: QueueEntry[], now: number): QueueEntry[] {
  return entries.filter((entry) => now - entry.queuedAt < MAX_AGE_MS);
}

const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 30_000;
const LOCK_POLL_MS = 25;
const inProcess = new Map<string, Promise<unknown>>();

/**
 * Runs one read-modify-write of the queue at a time: in this process through
 * a promise chain, across processes (the daemon queues while a terminal
 * flushes) through a lock file. A lock left by a crashed process goes stale.
 */
async function withQueueLock<T>(
  file: string,
  run: () => Promise<T>,
): Promise<T> {
  const previous = inProcess.get(file) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      const lock = `${file}.lock`;
      await fs.mkdir(path.dirname(file), { recursive: true });
      const deadline = Date.now() + LOCK_WAIT_MS;
      for (;;) {
        try {
          const handle = await fs.open(lock, 'wx', 0o600);
          await handle.close();
          break;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
          const stat = await fs.stat(lock).catch(() => undefined);
          if (stat && Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
            await fs.rm(lock, { force: true });
            continue;
          }
          if (Date.now() > deadline) {
            throw new Error('the gateway deletion queue is locked');
          }
          await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
        }
      }
      try {
        return await run();
      } finally {
        await fs.rm(lock, { force: true });
      }
    });
  inProcess.set(file, next);
  try {
    return await next;
  } finally {
    if (inProcess.get(file) === next) inProcess.delete(file);
  }
}

/** Remembers deleted sessions whose gateway artifacts still have to go. */
export async function queueGatewayArtifactDeletions(
  sessionIds: readonly string[],
  deps: GatewayDeletionDeps = {},
): Promise<void> {
  const file = queuePath(deps.dir);
  if (sessionIds.length === 0 || !file) return;
  await withQueueLock(file, async () => {
    const now = deps.now?.() ?? Date.now();
    const added = new Set(sessionIds);
    const entries = fresh(await readQueue(file), now).filter(
      (entry) => !added.has(entry.sessionId),
    );
    for (const sessionId of added) entries.push({ sessionId, queuedAt: now });
    await writeQueue(file, entries.slice(-MAX_ENTRIES));
  });
}

/** Remembers a deleted session whose gateway artifacts still have to go. */
export function queueGatewayArtifactDeletion(
  sessionId: string,
  deps: GatewayDeletionDeps = {},
): Promise<void> {
  return queueGatewayArtifactDeletions([sessionId], deps);
}

/**
 * Asks the gateway to drop the artifacts of every queued session. An entry
 * goes once the gateway answered for it, success or not found; one the
 * gateway did not answer stays for a later process.
 */
export async function flushGatewayArtifactDeletions(
  endpoint: GatewayEndpoint,
  deps: GatewayDeletionDeps = {},
): Promise<void> {
  const file = queuePath(deps.dir);
  if (!file) return;
  const all = await readQueue(file);
  if (all.length === 0) return;
  const queued = fresh(all, deps.now?.() ?? Date.now());
  const done = new Set<string>();
  for (const entry of queued) {
    try {
      await deleteGatewaySessionArtifacts(endpoint, entry.sessionId, deps);
      done.add(entry.sessionId);
    } catch (error) {
      // An old gateway without the route, or a refusal, will say the same
      // next time; only a missing answer is worth keeping the entry for.
      if (error instanceof GatewayArtifactError && error.status !== undefined) {
        done.add(entry.sessionId);
      } else {
        break;
      }
    }
  }
  // Under the lock, so entries queued while the requests ran stay.
  await withQueueLock(file, async () => {
    const remaining = fresh(
      await readQueue(file),
      deps.now?.() ?? Date.now(),
    ).filter((entry) => !done.has(entry.sessionId));
    await writeQueue(file, remaining);
  });
}

/**
 * Drops the gateway artifacts of a session just deleted, without holding up
 * the deletion: the gateway expires them on its own if this never lands.
 * A session whose model does not go through a gateway is left alone; one
 * the gateway did not answer for is queued for a later process, and earlier
 * queued sessions go along with a deletion that lands.
 */
export function deleteGatewayArtifactsForSession(
  generator: Parameters<typeof resolveGatewayEndpoint>[0],
  sessionId: string,
  deps: GatewayDeletionDeps = {},
): Promise<void> {
  const endpoint = resolveGatewayEndpoint(generator);
  const run = async () => {
    if (!endpoint) return;
    try {
      await deleteGatewaySessionArtifacts(endpoint, sessionId, deps);
    } catch (error) {
      if (
        !(error instanceof GatewayArtifactError) ||
        error.status === undefined
      ) {
        await queueGatewayArtifactDeletion(sessionId, deps);
      }
      throw error;
    }
    await flushGatewayArtifactDeletions(endpoint, deps);
  };
  return run().catch((error: unknown) => {
    debugLogger.debug(
      `Gateway artifacts of the deleted session were not removed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  });
}

/**
 * Sends the queued deletions when the session's model goes through a
 * gateway; does nothing otherwise. Never rejects.
 */
export async function flushGatewayArtifactDeletionsFor(
  generator: Parameters<typeof resolveGatewayEndpoint>[0],
  deps: GatewayDeletionDeps = {},
): Promise<void> {
  const endpoint = resolveGatewayEndpoint(generator);
  if (!endpoint) return;
  await flushGatewayArtifactDeletions(endpoint, deps).catch(
    (error: unknown) => {
      debugLogger.debug(
        `Queued gateway artifact deletions not sent: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    },
  );
}
