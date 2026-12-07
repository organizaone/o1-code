/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { render } from 'ink-testing-library';
import { Text, useIsScreenReaderEnabled } from 'ink';
import { Spinner, useMarkerSpinnerFrame } from './RespondingSpinner.js';
import { glyphs, setGlyphMode } from '../glyphs.js';

vi.mock('ink', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ink')>();
  return { ...actual, useIsScreenReaderEnabled: vi.fn(() => false) };
});

function MarkerProbe({ active }: { active: boolean }) {
  return <Text>{useMarkerSpinnerFrame(active) ?? 'still'}</Text>;
}

describe('useMarkerSpinnerFrame', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.mocked(useIsScreenReaderEnabled).mockReturnValue(false);
  });

  it('cycles the one-cell glyph frames while active', () => {
    vi.useFakeTimers();
    const { lastFrame } = render(<MarkerProbe active />);
    const frames = glyphs().spinnerFrames;
    expect(lastFrame()).toBe(frames[0]);
    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(lastFrame()).toBe(frames[1]);
  });

  it('keeps one-cell frames at the slower tmux pace', () => {
    vi.useFakeTimers();
    vi.stubEnv('TMUX', '/tmp/tmux-1000/default,12345,0');
    const { lastFrame, unmount } = render(<MarkerProbe active />);
    const frames = glyphs().spinnerFrames;
    expect(lastFrame()).toBe(frames[0]);
    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(lastFrame()).toBe(frames[0]);
    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(lastFrame()).toBe(frames[1]);
    unmount();
  });

  it('stops its timer once inactive', () => {
    vi.useFakeTimers();
    const { lastFrame, rerender } = render(<MarkerProbe active />);
    expect(vi.getTimerCount()).toBe(1);
    rerender(<MarkerProbe active={false} />);
    expect(lastFrame()).toBe('still');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stays still under a screen reader', () => {
    vi.useFakeTimers();
    vi.mocked(useIsScreenReaderEnabled).mockReturnValue(true);
    const { lastFrame } = render(<MarkerProbe active />);
    expect(lastFrame()).toBe('still');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('<Spinner />', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses the ASCII frames in compatibility glyph mode', () => {
    setGlyphMode('compat');
    try {
      const frame = render(<Spinner />).lastFrame() ?? '';
      expect(['|', '/', '-', '\\']).toContain(frame.trim());
    } finally {
      setGlyphMode('full');
    }
  });

  it('uses a low-frequency fixed-width indicator inside tmux', () => {
    vi.stubEnv('TMUX', '/tmp/tmux-1000/default,12345,0');

    const { lastFrame } = render(<Spinner />);

    expect(lastFrame()).toContain('.');
  });

  // Regression: Footer.tsx renders <Spinner /> inside a <Text> wrapper
  // ('<Text>...<Spinner /> {msg}</Text>'). Ink forbids <Box> from being
  // nested inside <Text>, so the tmux branch must return a <Text>, not a
  // <Box>-wrapped one — otherwise the CLI throws on startup inside tmux.
  it('renders without throwing when nested inside a <Text> (Footer context)', () => {
    vi.stubEnv('TMUX', '/tmp/tmux-1000/default,12345,0');

    expect(() =>
      render(
        <Text>
          <Spinner /> startup message
        </Text>,
      ),
    ).not.toThrow();
  });
});
