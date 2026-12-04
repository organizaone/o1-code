/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import stringWidth from 'string-width';
import { describe, expect, it } from 'vitest';
import {
  readCapacityLimit,
  renderCapacityPicker,
  toCapacityRows,
} from './capacity-picker.js';

const list = [
  {
    sessionId: 'a',
    state: {
      ownership: 'managed',
      sessionState: 'working',
      processState: 'alive',
      attachState: 'attached',
      projectCwd: '/work/a',
      activeCwd: '/work/a',
      updatedAt: '2026-12-04T00:00:00.000Z',
    },
    rosterEntry: { displayName: 'Refactor the parser' },
  },
  {
    sessionId: 'b',
    state: {
      ownership: 'managed',
      sessionState: 'idle',
      processState: 'exited',
      attachState: 'detached',
      projectCwd: '/work/b',
      activeCwd: '/work/b',
      updatedAt: '2026-12-04T00:00:00.000Z',
    },
  },
  {
    sessionId: 'c',
    state: {
      ownership: 'unmanaged',
      sessionState: 'idle',
      processState: 'alive',
      attachState: 'detached',
      projectCwd: '/work/c',
      activeCwd: '/work/c',
      updatedAt: '2026-12-04T00:00:00.000Z',
    },
  },
];

describe('capacity picker', () => {
  it('lists only the managed sessions that hold a slot', () => {
    expect(toCapacityRows(list)).toEqual([
      expect.objectContaining({
        sessionId: 'a',
        title: 'Refactor the parser',
        state: 'Working',
        folder: '/work/a',
        openElsewhere: true,
      }),
    ]);
    expect(toCapacityRows('not a list')).toEqual([]);
  });

  it('reads the limit from the supervisor message', () => {
    expect(
      readCapacityLimit(
        new Error('Agent session capacity reached (3 managed workers).'),
      ),
    ).toBe(3);
    expect(readCapacityLimit(new Error('other'))).toBeUndefined();
  });

  it.each([40, 80, 120])('keeps every row within %i columns', (columns) => {
    const rows = toCapacityRows(list);
    const output = renderCapacityPicker(rows, {
      columns,
      rows: 16,
      selected: 1,
      allowDirect: true,
      limit: 3,
      message: 'The session is still closing. Choose again or press esc.',
      now: Date.parse('2026-12-04T02:00:00.000Z'),
    });
    const plain = output.replace(
      new RegExp(String.raw`\x1b\[[0-9;?]*[A-Za-z]`, 'gu'),
      '',
    );
    expect(plain).toContain('Open a direct session');
    for (const line of plain.split('\n')) {
      expect(stringWidth(line)).toBeLessThanOrEqual(columns);
    }
  });
});
