/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

export interface SupervisorChangeSource {
  subscribe(
    onEvent: () => void,
    onError?: (error: Error) => void,
  ): { dispose(): void };
}

export interface SupervisorChangeWatch {
  /**
   * Settles on the next change the supervisor announces, or at once when one
   * arrived since the previous call. Aborting the signal withdraws the wait,
   * so a change that comes later is kept for the next call.
   */
  next(signal?: AbortSignal): Promise<void>;
  dispose(): void;
}

export interface SupervisorChangeWatchOptions {
  retryBaseMs?: number;
  retryMaxMs?: number;
}

const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 30_000;

/**
 * Turns the supervisor's change subscription into something a loop can wait
 * on, so the foreground reads the session only when it changed instead of
 * polling it. A dropped subscription is opened again with a growing delay;
 * the first wait after a reopening settles at once, since changes may have
 * been missed while it was down.
 */
export function watchSupervisorChanges(
  source: SupervisorChangeSource,
  options: SupervisorChangeWatchOptions = {},
): SupervisorChangeWatch {
  const baseMs = options.retryBaseMs ?? RETRY_BASE_MS;
  const maxMs = options.retryMaxMs ?? RETRY_MAX_MS;
  let dirty = true;
  const waiters = new Set<() => void>();
  let subscription: { dispose(): void } | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let disposed = false;

  const wake = () => {
    if (disposed) return;
    if (waiters.size === 0) {
      dirty = true;
      return;
    }
    const woken = [...waiters];
    waiters.clear();
    for (const resolve of woken) resolve();
  };

  const open = () => {
    if (disposed) return;
    subscription = source.subscribe(
      () => {
        failures = 0;
        wake();
      },
      () => {
        subscription?.dispose();
        subscription = undefined;
        if (disposed) return;
        const delayMs = Math.min(maxMs, baseMs * 2 ** failures);
        failures += 1;
        retryTimer = setTimeout(() => {
          retryTimer = undefined;
          open();
          wake();
        }, delayMs);
        retryTimer.unref?.();
      },
    );
  };

  open();

  return {
    next(signal) {
      if (dirty || disposed || signal?.aborted) {
        if (!signal?.aborted) dirty = false;
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        const done = () => {
          signal?.removeEventListener('abort', withdraw);
          resolve();
        };
        const withdraw = () => {
          waiters.delete(done);
          resolve();
        };
        waiters.add(done);
        signal?.addEventListener('abort', withdraw, { once: true });
      });
    },
    dispose() {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      subscription?.dispose();
      subscription = undefined;
      const woken = [...waiters];
      waiters.clear();
      for (const resolve of woken) resolve();
    },
  };
}
