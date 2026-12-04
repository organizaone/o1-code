/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import stringWidth from 'string-width';
import { describe, expect, it, vi } from 'vitest';
import {
  decodeKeys,
  readCapacityLimit,
  renderCapacityPicker,
  runCapacityPicker,
  toCapacityRows,
} from './capacity-picker.js';

function stripAnsi(value: string): string {
  return value.replace(
    new RegExp(String.raw`\x1b\[[0-9;?]*[A-Za-z]`, 'gu'),
    '',
  );
}

function fakeTty(): () => void {
  const stdin = process.stdin as NodeJS.ReadStream;
  const saved = {
    stdinTty: Object.getOwnPropertyDescriptor(stdin, 'isTTY'),
    stdoutTty: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY'),
    setRawMode: Object.getOwnPropertyDescriptor(stdin, 'setRawMode'),
  };
  Object.defineProperty(stdin, 'isTTY', { configurable: true, value: true });
  Object.defineProperty(process.stdout, 'isTTY', {
    configurable: true,
    value: true,
  });
  Object.defineProperty(stdin, 'setRawMode', {
    configurable: true,
    value: () => stdin,
  });
  vi.spyOn(stdin, 'resume').mockReturnValue(stdin);
  vi.spyOn(stdin, 'pause').mockReturnValue(stdin);
  return () => {
    for (const [target, key, descriptor] of [
      [stdin, 'isTTY', saved.stdinTty],
      [process.stdout, 'isTTY', saved.stdoutTty],
      [stdin, 'setRawMode', saved.setRawMode],
    ] as const) {
      if (descriptor) Object.defineProperty(target, key, descriptor);
      else Reflect.deleteProperty(target, key);
    }
  };
}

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

  it('decodes arrows, enter and cancel from raw terminal bytes', () => {
    expect(decodeKeys('\x1b[A\x1bOB\r')).toEqual(['up', 'down', 'enter']);
    expect(decodeKeys('jk\n')).toEqual(['down', 'up', 'enter']);
    expect(decodeKeys('\x1b')).toEqual(['cancel']);
    expect(decodeKeys('\x03')).toEqual(['cancel']);
    expect(decodeKeys('\x1b[5~x')).toEqual([]);
  });

  it('strips control characters from session text', () => {
    const [row] = toCapacityRows([
      {
        ...list[0],
        rosterEntry: { displayName: 'Fix\nthe \x1b]0;evil\x07 parser' },
      },
    ]);
    expect([...(row?.title ?? '')].some((c) => c.charCodeAt(0) < 0x20)).toBe(
      false,
    );
    expect(row?.title.startsWith('Fix the')).toBe(true);
  });

  it('keeps the open-elsewhere mark visible next to a long path at 80 columns', () => {
    const rows = toCapacityRows([
      {
        ...list[0],
        state: {
          ...list[0]!.state,
          activeCwd:
            'C:\\Users\\someone\\Workspace\\organization\\a-very-long-project-name',
        },
      },
    ]);
    const plain = stripAnsi(
      renderCapacityPicker(rows, {
        columns: 80,
        rows: 16,
        selected: 0,
        allowDirect: true,
      }),
    );
    expect(plain).toContain('open in another window');
    // The path loses its start, never the folder name at its end.
    expect(plain).toMatch(/\.\.\.[a-z-]*-project-name|\.\.\.[a-z-]*ject-name/u);
    expect(plain).not.toContain('C:\\Users');
  });

  it('scrolls to keep the selected option visible in a short terminal', () => {
    const many = Array.from({ length: 8 }, (_, index) => ({
      sessionId: `s${index}`,
      title: `Task ${index}`,
      state: 'Idle',
      updatedAt: 0,
      folder: '/work',
      openElsewhere: false,
    }));
    const plain = stripAnsi(
      renderCapacityPicker(many, {
        columns: 80,
        rows: 10,
        selected: 8,
        allowDirect: true,
      }),
    );
    expect(plain).toContain('Open a direct session');
  });

  it('restores the terminal when drawing fails', async () => {
    const restoreTty = fakeTty();
    const writes: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      const text = String(chunk);
      writes.push(text);
      if (text.includes('2J')) throw new Error('draw failed');
      return true;
    });
    try {
      await expect(
        runCapacityPicker(toCapacityRows(list), { allowDirect: true }),
      ).rejects.toThrow('draw failed');
      expect(writes.at(-1)).toContain('?1049l');
      expect(process.stdin.listenerCount('data')).toBe(0);
    } finally {
      vi.restoreAllMocks();
      restoreTty();
    }
  });

  it('returns the chosen option from raw input', async () => {
    const restoreTty = fakeTty();
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      const start = Date.now();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
      const choice = runCapacityPicker(toCapacityRows(list), {
        allowDirect: true,
      });
      // Typed ahead before the picker was seen: discarded.
      process.stdin.emit('data', Buffer.from('\r'));
      clock.mockReturnValue(start + 500);
      // A paste or a burst with a newline: ignored.
      process.stdin.emit('data', Buffer.from('j\r'));
      // An arrow split across chunks is still an arrow, not Esc.
      process.stdin.emit('data', Buffer.from('\x1b'));
      process.stdin.emit('data', Buffer.from('[B'));
      process.stdin.emit('data', Buffer.from('\r'));
      await expect(choice).resolves.toEqual({ kind: 'direct' });
      expect(process.stdin.listenerCount('data')).toBe(0);
    } finally {
      vi.restoreAllMocks();
      restoreTty();
    }
  });

  it('cancels on a lone Esc once no sequence follows', async () => {
    const restoreTty = fakeTty();
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      const start = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(start + 1_000);
      const choice = runCapacityPicker(toCapacityRows(list), {
        allowDirect: true,
      });
      vi.mocked(Date.now).mockReturnValue(start + 2_000);
      process.stdin.emit('data', Buffer.from('\x1b'));
      await expect(choice).resolves.toEqual({ kind: 'cancel' });
    } finally {
      vi.restoreAllMocks();
      restoreTty();
    }
  });

  it('ignores Alt keys and other escape sequences', () => {
    expect(decodeKeys('\x1bOP\x1bj\x1b\x1b[A')).toEqual([]);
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
