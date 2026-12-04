/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import { render } from 'ink-testing-library';
import stripAnsi from 'strip-ansi';
import { SessionOpeningIndicator } from './SessionOpeningIndicator.js';

describe('SessionOpeningIndicator', () => {
  it('names the session being opened and the time so far', () => {
    const { lastFrame, unmount } = render(
      <SessionOpeningIndicator
        sessionId="s1"
        title="Fix the login flow"
        width={60}
      />,
    );
    const frame = stripAnsi(lastFrame() ?? '');
    expect(frame).toContain('Opening session · Fix the login flow');
    expect(frame).toContain('0s');
    unmount();
  });

  it('says only that a session opens when it has no name', () => {
    const { lastFrame, unmount } = render(
      <SessionOpeningIndicator sessionId="s1" width={60} />,
    );
    expect(stripAnsi(lastFrame() ?? '')).toContain('Opening session…');
    unmount();
  });

  it('keeps a long name on one row inside the width', () => {
    const { lastFrame, unmount } = render(
      <SessionOpeningIndicator
        sessionId="s1"
        title={'a very long session name '.repeat(10)}
        width={40}
      />,
    );
    const rows = stripAnsi(lastFrame() ?? '').split('\n');
    // Top border, one content row, bottom border.
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.length).toBeLessThanOrEqual(40);
    }
    expect(rows[1]).toContain('0s');
    unmount();
  });
});
