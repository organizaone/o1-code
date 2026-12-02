/**
 * @license
 * Copyright 2025 O1-Code
 * SPDX-License-Identifier: Apache-2.0
 */
// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionListItem } from '@organizaone/o1-code-core';
import type { Key, KeypressHandler } from '../contexts/KeypressContext.js';
import { useKeypress } from './useKeypress.js';
import { useSessionPicker } from './useSessionPicker.js';

type UseKeypressMockOptions = { isActive: boolean };

vi.mock('./useKeypress.js');

let activeKeypressHandler: KeypressHandler | null = null;

const session = (
  sessionId: string,
  overrides: Partial<SessionListItem> = {},
): SessionListItem => ({
  sessionId,
  cwd: '/repo',
  startTime: '2026-01-01T00:00:00.000Z',
  mtime: Date.now(),
  prompt: `prompt ${sessionId}`,
  filePath: `/repo/${sessionId}.jsonl`,
  ...overrides,
});

describe('useSessionPicker', () => {
  const onSelect = vi.fn();
  const onCancel = vi.fn();

  const sessions = [
    session('one', { prompt: 'alpha task' }),
    session('two', { prompt: 'beta task' }),
    session('three', { prompt: 'gamma task' }),
  ];

  beforeEach(() => {
    activeKeypressHandler = null;
    vi.mocked(useKeypress).mockImplementation(
      (handler: KeypressHandler, options?: UseKeypressMockOptions) => {
        activeKeypressHandler = options?.isActive ? handler : null;
      },
    );
    onSelect.mockClear();
    onCancel.mockClear();
  });

  const pressKey = (
    name: string,
    sequence: string = name,
    overrides: Partial<Key> = {},
  ) => {
    act(() => {
      if (!activeKeypressHandler) {
        throw new Error(`No active keypress handler for ${name}`);
      }
      activeKeypressHandler({
        name,
        sequence,
        ctrl: false,
        meta: false,
        shift: false,
        paste: false,
        ...overrides,
      });
    });
  };

  const renderPicker = (
    initialSessions: SessionListItem[] = sessions,
    options: Partial<Parameters<typeof useSessionPicker>[0]> = {},
  ) =>
    renderHook(() =>
      useSessionPicker({
        sessionService: null,
        initialSessions,
        maxVisibleItems: 5,
        onSelect,
        onCancel,
        ...options,
      }),
    );

  it('asks the listing to keep the sessions it is given, on every page', async () => {
    const listSessions = vi.fn(async (options: { cursor?: string }) =>
      options.cursor === undefined
        ? { items: [session('one')], hasMore: true, nextCursor: 'c1' }
        : { items: [session('two')], hasMore: false },
    );
    // One object for every render: the loader re-runs when it changes.
    const sessionService = { listSessions } as unknown as Parameters<
      typeof useSessionPicker
    >[0]['sessionService'];
    const { result } = renderHook(() =>
      useSessionPicker({
        sessionService,
        maxVisibleItems: 5,
        onSelect,
        onCancel,
        keepSessionIds: ['current'],
      }),
    );
    await act(async () => {});

    await act(async () => {
      await result.current.loadMoreSessions();
    });

    expect(listSessions).toHaveBeenCalledWith(
      expect.not.objectContaining({ cursor: expect.anything() }),
    );
    expect(listSessions).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: 'c1' }),
    );
    for (const [options] of listSessions.mock.calls) {
      expect(options).toEqual(
        expect.objectContaining({ keepSessionIds: ['current'] }),
      );
    }
  });

  it('uses Ctrl+N and Ctrl+P as readline aliases for list navigation', () => {
    const { result } = renderPicker();

    expect(result.current.selectedIndex).toBe(0);
    pressKey('n', '\u000E', { ctrl: true });
    expect(result.current.selectedIndex).toBe(1);

    pressKey('p', '\u0010', { ctrl: true });
    expect(result.current.selectedIndex).toBe(0);
  });

  it('uses Ctrl+P at the top of the list to enter search mode', () => {
    const { result } = renderPicker();

    expect(result.current.viewMode).toBe('list');
    pressKey('p', '\u0010', { ctrl: true });

    expect(result.current.viewMode).toBe('search');
    expect(result.current.selectedIndex).toBe(0);
  });

  it('uses Ctrl+N to leave search mode when matches exist', () => {
    const { result } = renderPicker();

    pressKey('/', '/');
    expect(result.current.viewMode).toBe('search');

    pressKey('n', '\u000E', { ctrl: true });

    expect(result.current.viewMode).toBe('list');
    expect(result.current.filteredSessions).toHaveLength(3);
  });

  it('keeps search mode on Ctrl+N when the query has no matches', () => {
    const { result } = renderPicker();

    pressKey('z', 'z');
    expect(result.current.viewMode).toBe('search');
    expect(result.current.filteredSessions).toHaveLength(0);

    pressKey('n', '\u000E', { ctrl: true });

    expect(result.current.viewMode).toBe('search');
    expect(result.current.filteredSessions).toHaveLength(0);
  });
});
