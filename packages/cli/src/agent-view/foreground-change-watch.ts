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
   * arrived since the previous call. Calls made while one is pending share it.
   */
  next(): Promise<void>;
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
  let pending: { promise: Promise<void>; resolve: () => void } | undefined;
  let subscription: { dispose(): void } | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let disposed = false;

  const wake = () => {
    if (disposed) return;
    if (pending) {
      const { resolve } = pending;
      pending = undefined;
      resolve();
      return;
    }
    dirty = true;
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
    next() {
      if (dirty || disposed) {
        dirty = false;
        return Promise.resolve();
      }
      if (!pending) {
        let resolve = () => {};
        const promise = new Promise<void>((done) => {
          resolve = done;
        });
        pending = { promise, resolve };
      }
      return pending.promise;
    },
    dispose() {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      subscription?.dispose();
      subscription = undefined;
      pending?.resolve();
      pending = undefined;
    },
  };
}
