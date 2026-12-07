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
import { deleteAgentSession } from './session-delete.js';
import { watchSupervisorChanges } from './foreground-change-watch.js';

const PEEK_RETRY_BASE_MS = 1_000;
const PEEK_RETRY_MAX_MS = 30_000;
const RESUME_RETRIES = 7;

/**
 * `managed`: the session ran under the supervisor and has ended.
 * `direct`: the user chose, at the capacity picker, to open a direct session;
 * the caller starts it.
 */
export type AgentSessionForegroundOutcome = 'managed' | 'direct';

export interface AgentSessionForegroundOptions {
  approvalMode?: string;
  /** Offer a direct session at the capacity picker. Defaults to true. */
  allowDirect?: boolean;
}

// A stubborn worker gets a 10 s graceful stop and 10 s more to exit.
const SLOT_RELEASE_TIMEOUT_MS = 25_000;
const SLOT_RELEASE_POLL_MS = 250;

export async function runAgentSessionForeground(
  onReady: () => void = () => {},
  options: AgentSessionForegroundOptions = {},
): Promise<AgentSessionForegroundOutcome> {
  const { allowDirect = true, ...dispatchOptions } = options;
  const supervisor = await ensureAgentViewSupervisor();
  const record = await readAgentViewSupervisor();
  if (!record?.authToken) {
    throw new Error('Agent session supervisor authentication is unavailable.');
  }
  const authToken = record.authToken;
  let ownerId = randomUUID();
  let lease = await watchAgentViewOwner(supervisor.socketPath, ownerId, {
    authToken,
  });
  let created: unknown;
  let notice: string | undefined;
  let emptyRetried = false;
  let retried = false;
  for (;;) {
    try {
      created = await callAgentViewSupervisor(
        supervisor.socketPath,
        'dispatch',
        { cwd: process.cwd(), interactive: true, ownerId, ...dispatchOptions },
        { authToken, timeoutMs: 30_000 },
      );
      break;
    } catch (error) {
      if (!isCapacityReached(error)) {
        lease.dispose();
        throw retried ? await retryFailure(error) : error;
      }
      let resolution: CapacityResolution;
      try {
        resolution = await resolveCapacity(supervisor, error, {
          allowDirect,
          retryWhenEmpty: !emptyRetried,
          ...(notice ? { notice } : {}),
        });
      } catch (pickerError) {
        lease.dispose();
        throw pickerError;
      }
      if (resolution.kind === 'retry') {
        notice = resolution.notice;
        if (resolution.empty) emptyRetried = true;
        // The picker may have been open for minutes: a fresh owner lease
        // keeps a dropped one from failing the retried dispatch.
        lease.dispose();
        if (!resolution.empty) retried = true;
        ownerId = randomUUID();
        try {
          lease = await watchAgentViewOwner(supervisor.socketPath, ownerId, {
            authToken,
          });
        } catch (leaseError) {
          throw await retryFailure(leaseError);
        }
        continue;
      }
      lease.dispose();
      if (resolution.kind === 'direct') return 'direct';
      throw resolution.error;
    }
  }
  if (!isRecord(created) || typeof created['sessionId'] !== 'string') {
    lease.dispose();
    throw new Error('Agent session supervisor returned no session ID.');
  }
  const sessionId = created['sessionId'];
  const controller = new AgentSessionForegroundController(
    createSupervisorForegroundTransport({
      socketPath: supervisor.socketPath,
      authToken,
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
          {
            deleteSession: (row) =>
              deleteAgentSession(row, {
                removeManaged: (id) =>
                  supervisor.remove(id, { refuseAttached: true }),
              }),
          },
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
              { authToken },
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
  return 'managed';
}

/** A capacity refusal the user has seen, carrying a message ready to print. */
export class AgentSessionCapacityError extends Error {
  override readonly name = 'AgentSessionCapacityError';
  readonly code = 'capacity_reached';
}

/**
 * After the user acted at the picker, a failed retry must not turn into a
 * direct session they did not choose: report it like a capacity refusal.
 */
async function retryFailure(
  error: unknown,
): Promise<AgentSessionCapacityError> {
  const { t } = await import('../i18n/index.js');
  return new AgentSessionCapacityError(
    t('Could not open a new session after the change: {{error}}', {
      error: error instanceof Error ? error.message : String(error),
    }),
  );
}

type CapacityResolution =
  | { kind: 'retry'; notice?: string; empty?: boolean }
  | { kind: 'direct' }
  | { kind: 'cancel'; error: AgentSessionCapacityError };

interface CapacitySupervisor {
  list(): Promise<unknown>;
  stop(sessionId: string): Promise<unknown>;
  peek(sessionId: string): Promise<unknown>;
}

async function resolveCapacity(
  supervisor: CapacitySupervisor,
  error: unknown,
  options: { allowDirect: boolean; retryWhenEmpty: boolean; notice?: string },
): Promise<CapacityResolution> {
  const picker = await import('./capacity-picker.js');
  const limit = picker.readCapacityLimit(error);
  const interactive = picker.canRunCapacityPicker();
  const list = interactive ? await supervisor.list().catch(() => []) : [];
  const look = picker.readCapacityTheme(list);
  const { initializeI18n, resolveLanguageSetting, t } = await import(
    '../i18n/index.js'
  );
  await initializeI18n(
    resolveLanguageSetting(
      look.language && look.language !== 'auto' ? look.language : undefined,
    ),
  ).catch(() => {});
  const cancel = (): CapacityResolution => ({
    kind: 'cancel',
    error: new AgentSessionCapacityError(picker.capacityReachedMessage(limit)),
  });
  if (!interactive) return cancel();
  const rows = picker.toCapacityRows(list);
  // The listing heals dead records too, so an empty one usually means the
  // slot freed in the meantime: try once more before asking.
  if (rows.length === 0 && options.retryWhenEmpty) {
    return { kind: 'retry', empty: true };
  }
  const choice = await picker.runCapacityPicker(rows, {
    allowDirect: options.allowDirect,
    theme: look.theme,
    ...(look.themeName ? { themeName: look.themeName } : {}),
    ...(limit ? { limit } : {}),
    ...(options.notice ? { message: options.notice } : {}),
  });
  if (choice.kind === 'direct') return { kind: 'direct' };
  if (choice.kind === 'cancel') return cancel();
  process.stderr.write(
    `${t('Closing "{{title}}"…', { title: choice.title })}\n`,
  );
  try {
    await supervisor.stop(choice.sessionId);
  } catch (stopError) {
    return {
      kind: 'retry',
      notice: t('Could not close the session: {{error}}', {
        error:
          stopError instanceof Error ? stopError.message : String(stopError),
      }),
    };
  }
  return (await waitForSlotRelease(supervisor, choice.sessionId))
    ? { kind: 'retry' }
    : {
        kind: 'retry',
        notice: t('The session is still closing. Choose again or press esc.'),
      };
}

async function waitForSlotRelease(
  supervisor: CapacitySupervisor,
  sessionId: string,
): Promise<boolean> {
  const deadline = Date.now() + SLOT_RELEASE_TIMEOUT_MS;
  for (;;) {
    let snapshot: unknown;
    try {
      snapshot = await supervisor.peek(sessionId);
    } catch {
      return true;
    }
    const processState = readState(snapshot)?.['processState'];
    if (
      processState !== 'starting' &&
      processState !== 'alive' &&
      processState !== 'restarting' &&
      processState !== 'hibernating'
    ) {
      return true;
    }
    if (Date.now() >= deadline) return false;
    await delay(SLOT_RELEASE_POLL_MS);
  }
}

function isCapacityReached(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error as { code?: unknown }).code === 'capacity_reached'
  );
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
