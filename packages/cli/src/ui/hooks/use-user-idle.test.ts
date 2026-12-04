/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */
// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUserIdle } from './use-user-idle.js';

const keypress = vi.hoisted(() => ({
  handler: undefined as (() => void) | undefined,
  mouse: new Set<() => void>(),
}));

vi.mock('./useKeypress.js', () => ({
  useKeypress: (handler: () => void) => {
    keypress.handler = handler;
  },
}));

vi.mock('../contexts/KeypressContext.js', () => ({
  useKeypressContext: () => ({
    subscribeMouse: (handler: () => void) => keypress.mouse.add(handler),
    unsubscribeMouse: (handler: () => void) => keypress.mouse.delete(handler),
  }),
}));

describe('useUserIdle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends idle on mouse input too', () => {
    const { result, unmount } = renderHook(() => useUserIdle(1_000, false));
    act(() => vi.advanceTimersByTime(1_000));
    expect(result.current).toBe(true);
    act(() => {
      for (const handler of keypress.mouse) handler();
    });
    expect(result.current).toBe(false);
    unmount();
    expect(keypress.mouse.size).toBe(0);
  });

  it('turns idle after the quiet period and back on a key', () => {
    const { result } = renderHook(() => useUserIdle(1_000, false));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(999));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);

    act(() => keypress.handler?.());
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(999));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it('restarts the quiet period on every key', () => {
    const { result } = renderHook(() => useUserIdle(1_000, false));
    act(() => vi.advanceTimersByTime(800));
    act(() => keypress.handler?.());
    act(() => vi.advanceTimersByTime(800));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe(true);
  });

  it('is never idle while busy, and counts the quiet period from its end', () => {
    const { result, rerender } = renderHook(
      ({ busy }) => useUserIdle(1_000, busy),
      { initialProps: { busy: false } },
    );
    act(() => vi.advanceTimersByTime(1_000));
    expect(result.current).toBe(true);
    rerender({ busy: true });
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(5_000));
    expect(result.current).toBe(false);
    rerender({ busy: false });
    act(() => vi.advanceTimersByTime(999));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });
});
