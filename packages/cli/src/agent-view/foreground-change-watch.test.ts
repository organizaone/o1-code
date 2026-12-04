/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchSupervisorChanges } from './foreground-change-watch.js';

function fakeSource() {
  const subscriptions: Array<{
    onEvent: () => void;
    onError?: (error: Error) => void;
    disposed: boolean;
  }> = [];
  return {
    subscriptions,
    subscribe(onEvent: () => void, onError?: (error: Error) => void) {
      const entry = { onEvent, onError, disposed: false };
      subscriptions.push(entry);
      return {
        dispose: () => {
          entry.disposed = true;
        },
      };
    },
  };
}

const settled = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

describe('watchSupervisorChanges', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('settles at once the first time, then only on a change', async () => {
    const source = fakeSource();
    const watch = watchSupervisorChanges(source);
    expect(await settled(watch.next())).toBe(true);
    const waiting = watch.next();
    expect(await settled(waiting)).toBe(false);
    source.subscriptions[0]!.onEvent();
    expect(await settled(waiting)).toBe(true);
    watch.dispose();
  });

  it('keeps a change that arrives while nobody waits', async () => {
    const source = fakeSource();
    const watch = watchSupervisorChanges(source);
    await watch.next();
    source.subscriptions[0]!.onEvent();
    expect(await settled(watch.next())).toBe(true);
    watch.dispose();
  });

  it('keeps a change for the next call when an earlier wait was withdrawn', async () => {
    const source = fakeSource();
    const watch = watchSupervisorChanges(source);
    await watch.next();
    const turn = new AbortController();
    const withdrawn = watch.next(turn.signal);
    turn.abort();
    expect(await settled(withdrawn)).toBe(true);
    source.subscriptions[0]!.onEvent();
    expect(await settled(watch.next())).toBe(true);
    watch.dispose();
  });

  it('reopens a dropped subscription with a growing delay and wakes the waiter', async () => {
    vi.useFakeTimers();
    const source = fakeSource();
    const watch = watchSupervisorChanges(source, {
      retryBaseMs: 100,
      retryMaxMs: 250,
    });
    await watch.next();
    const waiting = watch.next();
    source.subscriptions[0]!.onError?.(new Error('closed'));
    expect(source.subscriptions[0]!.disposed).toBe(true);
    await vi.advanceTimersByTimeAsync(99);
    expect(source.subscriptions).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(source.subscriptions).toHaveLength(2);
    expect(await settled(waiting)).toBe(true);

    source.subscriptions[1]!.onError?.(new Error('closed'));
    await vi.advanceTimersByTimeAsync(199);
    expect(source.subscriptions).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(source.subscriptions).toHaveLength(3);

    source.subscriptions[2]!.onError?.(new Error('closed'));
    await vi.advanceTimersByTimeAsync(250);
    expect(source.subscriptions).toHaveLength(4);
    watch.dispose();
  });

  it('stops reopening and releases a waiter once disposed', async () => {
    vi.useFakeTimers();
    const source = fakeSource();
    const watch = watchSupervisorChanges(source, { retryBaseMs: 10 });
    await watch.next();
    const waiting = watch.next();
    source.subscriptions[0]!.onError?.(new Error('closed'));
    watch.dispose();
    expect(await settled(waiting)).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(source.subscriptions).toHaveLength(1);
  });
});
