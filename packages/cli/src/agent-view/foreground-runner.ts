/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { ensureAgentViewSupervisor } from './supervisor-runner.js';
import {
  callAgentViewSupervisor,
  watchAgentViewOwner,
} from './supervisor-client.js';
import { readAgentViewSupervisor } from './supervisor-store.js';
import { AgentSessionForegroundController } from './foreground-controller.js';
import { createSupervisorForegroundTransport } from './supervisor-foreground-transport.js';
import { loadAgentSessionCatalog } from './session-catalog.js';
import { runAgentSessionDashboard } from './session-dashboard.js';
import { watchSupervisorChanges } from './foreground-change-watch.js';

const PEEK_RETRY_BASE_MS = 1_000;
const PEEK_RETRY_MAX_MS = 30_000;
const RESUME_RETRIES = 7;

export async function runAgentSessionForeground(
  onReady: () => void = () => {},
  options: { approvalMode?: string } = {},
): Promise<void> {
  const supervisor = await ensureAgentViewSupervisor();
  const record = await readAgentViewSupervisor();
  if (!record?.authToken) {
    throw new Error('Agent session supervisor authentication is unavailable.');
  }
  const ownerId = randomUUID();
  const lease = await watchAgentViewOwner(supervisor.socketPath, ownerId, {
    authToken: record.authToken,
  });
  let created: unknown;
  try {
    created = await callAgentViewSupervisor(
      supervisor.socketPath,
      'dispatch',
      { cwd: process.cwd(), interactive: true, ownerId, ...options },
      { authToken: record.authToken, timeoutMs: 30_000 },
    );
  } catch (error) {
    lease.dispose();
    throw error;
  }
  if (!isRecord(created) || typeof created['sessionId'] !== 'string') {
    lease.dispose();
    throw new Error('Agent session supervisor returned no session ID.');
  }
  const sessionId = created['sessionId'];
  const controller = new AgentSessionForegroundController(
    createSupervisorForegroundTransport({
      socketPath: supervisor.socketPath,
      authToken: record.authToken,
      peek: (id) => supervisor.peek(id),
    }),
  );
  const changes = watchSupervisorChanges(supervisor);
  let attached = false;
  try {
    await controller.select(sessionId);
    attached = true;
    onReady();
    let activeId = sessionId;
    let lastDashboardRequestId: string | undefined;
    // After a switch whose first read failed, the next read only learns the
    // target's current request, which must not reopen the dashboard.
    let adoptNextRequestId = false;
    let peekFailures = 0;
    while (controller.activeSessionId) {
      // Wait for a change the supervisor announces, not a timer: an idle
      // session sends no requests. A failed read is retried with a growing
      // delay and never ends the session; the terminal stream is what does.
      const turn = new AbortController();
      try {
        await Promise.race([
          changes.next(turn.signal),
          controller.whenInactive(turn.signal),
          ...(peekFailures > 0
            ? [
                delay(
                  Math.min(
                    PEEK_RETRY_MAX_MS,
                    PEEK_RETRY_BASE_MS * 2 ** (peekFailures - 1),
                  ),
                  undefined,
                  { ref: false, signal: turn.signal },
                ).catch(() => {}),
              ]
            : []),
        ]);
      } finally {
        turn.abort();
      }
      if (!controller.activeSessionId) break;
      let snapshot: unknown;
      try {
        snapshot = await supervisor.peek(activeId);
        peekFailures = 0;
      } catch {
        peekFailures += 1;
        continue;
      }
      const state = readState(snapshot);
      if (state?.['processState'] === 'exited') break;
      const requestId = readDashboardRequestId(snapshot);
      if (adoptNextRequestId) {
        adoptNextRequestId = false;
        lastDashboardRequestId = requestId;
        continue;
      }
      if (!requestId || requestId === lastDashboardRequestId) continue;
      try {
        await controller.suspend();
      } catch {
        // The request stays unanswered: the change the reattach announces
        // brings the loop back to it.
        await resumeWithRetry(controller);
        continue;
      }
      lastDashboardRequestId = requestId;
      try {
        const loadRows = () =>
          loadAgentSessionCatalog(process.cwd(), activeId, () =>
            supervisor.list(),
          );
        const theme = readDashboardTheme(snapshot);
        const target = await runAgentSessionDashboard(
          loadRows,
          activeId,
          theme,
          readDashboardLanguage(snapshot),
          readDashboardThemeName(snapshot),
        );
        if (target && target !== activeId) {
          const row = (await loadRows()).find(
            (candidate) => candidate.sessionId === target,
          );
          if (!row?.switchable)
            throw new Error(`Session ${target} is unavailable.`);
          if (row.source === 'saved') {
            await supervisor.adopt({
              sessionId: target,
              projectCwd: row.workspace,
              activeCwd: row.workspace,
              terminal: {
                columns: process.stdout.columns ?? 80,
                rows: process.stdout.rows ?? 24,
              },
              ownerId,
              interactive: true,
            });
          } else {
            await callAgentViewSupervisor(
              supervisor.socketPath,
              'claimOwner',
              { ownerId, sessionId: target },
              { authToken: record.authToken },
            );
          }
          await controller.select(target);
          activeId = target;
          try {
            lastDashboardRequestId = readDashboardRequestId(
              await supervisor.peek(target),
            );
          } catch {
            adoptNextRequestId = true;
          }
        } else {
          await controller.resume();
        }
      } catch (error) {
        await resumeWithRetry(controller);
        process.stderr.write(
          `Could not switch agent session: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
  } catch (error) {
    if (!attached) await supervisor.stop(sessionId).catch(() => {});
    throw error;
  } finally {
    changes.dispose();
    try {
      // The session is ending: a slow detach must not become its last word.
      await controller.suspend().catch(() => {});
    } finally {
      lease.dispose();
    }
  }
}

/**
 * Brings the terminal back after the dashboard. A supervisor slow to answer
 * right after a machine wakes is retried for about two minutes; any other
 * failure, such as a session that is gone, ends the session at once.
 */
async function resumeWithRetry(
  controller: AgentSessionForegroundController,
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await controller.resume();
      return;
    } catch (error) {
      if (attempt >= RESUME_RETRIES || !isTransientSupervisorError(error)) {
        throw error;
      }
      await delay(
        Math.min(PEEK_RETRY_MAX_MS, PEEK_RETRY_BASE_MS * 2 ** attempt),
      );
    }
  }
}

const TRANSIENT_ERROR_CODES = new Set([
  'timeout',
  'closed',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOENT',
  'EPIPE',
]);

function isTransientSupervisorError(error: unknown): boolean {
  if (error instanceof AggregateError) {
    return error.errors.every(isTransientSupervisorError);
  }
  const code = isRecord(error) ? error['code'] : undefined;
  if (typeof code === 'string' && TRANSIENT_ERROR_CODES.has(code)) return true;
  return error instanceof Error && /did not detach in time/.test(error.message);
}

function readDashboardRequestId(snapshot: unknown): string | undefined {
  if (!isRecord(snapshot) || !isRecord(snapshot['activity'])) return undefined;
  const id = snapshot['activity']['dashboardRequestId'];
  return typeof id === 'string' ? id : undefined;
}

function readDashboardTheme(snapshot: unknown): 'dark' | 'light' {
  if (!isRecord(snapshot) || !isRecord(snapshot['activity'])) return 'dark';
  return snapshot['activity']['theme'] === 'light' ? 'light' : 'dark';
}

function readDashboardThemeName(snapshot: unknown): string | undefined {
  if (!isRecord(snapshot) || !isRecord(snapshot['activity'])) return undefined;
  const name = snapshot['activity']['themeName'];
  return typeof name === 'string' ? name : undefined;
}

function readDashboardLanguage(snapshot: unknown): string {
  if (!isRecord(snapshot) || !isRecord(snapshot['activity'])) return 'auto';
  const language = snapshot['activity']['language'];
  return typeof language === 'string' ? language : 'auto';
}

function readState(snapshot: unknown): Record<string, unknown> | undefined {
  if (!isRecord(snapshot) || !isRecord(snapshot['state'])) return undefined;
  return snapshot['state'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
