/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  renderAgentSessionDashboard,
  runAgentSessionDashboard,
} from './session-dashboard.js';
import type { AgentSessionRow } from './session-catalog.js';
import stringWidth from 'string-width';

const rows: AgentSessionRow[] = [
  {
    sessionId: 'a',
    workspace: 'C:/Workspace/o1-code',
    title: 'Corrigir indicador de conexão',
    status: 'idle',
    updatedAt: Date.now(),
    model: 'mimo-v2.6-flash',
    summary: 'A conexão já foi conferida.',
    current: true,
    switchable: true,
    source: 'live',
  },
  {
    sessionId: 'b',
    workspace: 'C:/Workspace/other',
    title: 'Revisar autenticação',
    status: 'working',
    updatedAt: Date.now() - 60_000,
    model: 'gpt-6.1-sol',
    current: false,
    switchable: true,
    source: 'live',
  },
];

describe('agent session dashboard', () => {
  it('shows grouped aligned columns and detail at wide widths', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      language: 'pt',
    });
    expect(frame).toContain('TAREFA');
    expect(frame).toContain('STATUS');
    expect(frame).toContain('TEMPO');
    expect(frame).toContain('MODELO');
    expect(frame).toContain('C:/Workspace/o1-code');
    expect(frame).toContain('C:/Workspace/other');
    expect(frame).toContain('RESUMO');
    expect(frame).toContain('mimo-v2.6-flash');
    expect(frame).toContain('Pressione / para buscar');
  });

  it('retains essential columns at narrow widths', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 60,
      rows: 18,
      selected: 1,
      language: 'pt',
      message: '',
    });
    expect(frame).toContain('TAREFA');
    expect(frame).toContain('STATUS');
    expect(frame).toContain('Revisar');
    expect(frame).not.toContain('RESUMO');
    expect(frame.split('\n').length).toBeLessThanOrEqual(18);
    expect(frame).toContain('Pressione / para buscar');
  });

  it('uses the active light-theme palette for selection', () => {
    const dark = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'dark',
      language: 'pt',
    });
    const light = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'light',
      language: 'pt',
    });
    expect(light).not.toBe(dark);
    expect(light).toContain('Corrigir indicador');
  });

  it('uses the active built-in theme instead of the default dark palette', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'dark',
      themeName: 'Ayu',
    });
    expect(frame).toContain('\x1b[48;2;11;14;20m');
    expect(frame).toContain('\x1b[38;2;174;172;166m');
  });

  it('renders the ANSI theme with its terminal color palette', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'dark',
      themeName: 'ANSI',
    });
    expect(frame).toContain('\x1b[48;2;30;30;46m');
    expect(frame).toContain('\x1b[37m');
  });

  it('expands the ANSI Light short foreground color', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'light',
      themeName: 'ANSI Light',
    });
    expect(frame).toContain('\x1b[48;2;250;250;250m');
    expect(frame).toContain('\x1b[38;2;68;68;68m');
  });

  it('falls back to the requested light palette for an unknown theme name', () => {
    const options = {
      columns: 120,
      rows: 30,
      selected: 0,
      theme: 'light',
    } as const;
    expect(
      renderAgentSessionDashboard(rows, {
        ...options,
        themeName: '../invalid',
      }),
    ).toBe(renderAgentSessionDashboard(rows, options));
  });

  it.each([
    ['dark', '10;18;32'],
    ['light', '247;249;252'],
  ] as const)(
    'paints the whole %s frame and keeps text foregrounds explicit',
    (theme, background) => {
      const frame = renderAgentSessionDashboard(rows, {
        columns: 120,
        rows: 30,
        selected: 0,
        theme,
      });
      let foreground = '';
      let currentBackground = '';
      let baseCells = 0;
      let selectedCells = 0;
      // eslint-disable-next-line no-control-regex -- inspect emitted terminal color sequences
      for (const token of frame.matchAll(/\x1b\[([0-9;]*)m|([^\x1b\n])/gu)) {
        if (token[1] !== undefined) {
          const values = token[1].split(';').map(Number);
          for (let index = 0; index < values.length; index++) {
            if (values[index] === 0) {
              foreground = '';
              currentBackground = '';
            } else if (
              (values[index] === 38 || values[index] === 48) &&
              values[index + 1] === 2
            ) {
              const rgb = values.slice(index + 2, index + 5).join(';');
              if (values[index] === 38) foreground = rgb;
              else currentBackground = rgb;
              index += 4;
            }
          }
        } else {
          expect(currentBackground).not.toBe('');
          if (currentBackground === background) baseCells++;
          else selectedCells++;
          if (token[2] !== ' ') expect(foreground).not.toBe('');
        }
      }
      expect(baseCells).toBeGreaterThan(0);
      expect(selectedCells).toBeGreaterThan(0);
      expect(foreground).toBe('');
      expect(currentBackground).toBe('');
    },
  );

  it('does not emit color sequences when NO_COLOR is set', () => {
    const original = process.env['NO_COLOR'];
    process.env['NO_COLOR'] = '1';
    try {
      const frame = renderAgentSessionDashboard(rows, {
        columns: 120,
        rows: 30,
        selected: 0,
        theme: 'light',
      });
      // eslint-disable-next-line no-control-regex -- detect terminal color sequences
      expect(frame).not.toMatch(/\x1b\[[0-9;]*m/u);
    } finally {
      if (original === undefined) delete process.env['NO_COLOR'];
      else process.env['NO_COLOR'] = original;
    }
  });

  it('keeps long content inside the frame across terminal widths', () => {
    const longRows = [
      {
        ...rows[0],
        title: 'Título extenso '.repeat(25),
        workspace: `C:/Workspace/${'folder/'.repeat(30)}`,
      },
    ];
    for (const columns of [20, 28, 60, 80, 120, 160]) {
      const frame = renderAgentSessionDashboard(longRows, {
        columns,
        rows: 24,
        selected: 0,
        language: 'pt',
      });
      for (const line of frame.split('\n')) {
        const plain = line.replace(
          new RegExp(String.raw`\x1b\[[0-9;]*m`, 'gu'),
          '',
        );
        expect(stringWidth(plain)).toBeLessThanOrEqual(columns);
      }
    }
  });

  it('uses English text for the English locale', () => {
    const frame = renderAgentSessionDashboard(rows, {
      columns: 120,
      rows: 24,
      selected: 0,
      language: 'en',
    });
    expect(frame).toContain('TASK');
    expect(frame).toContain('LAST MESSAGE');
    expect(frame).toContain('Press / to search');
  });

  it('places the delete shortcut before the closing Esc hint', () => {
    const wide = renderAgentSessionDashboard(rows, {
      columns: 140,
      rows: 24,
      selected: 0,
      language: 'en',
      canDelete: true,
    });
    expect(wide).toContain('enter open · d delete · esc back');
    const without = renderAgentSessionDashboard(rows, {
      columns: 140,
      rows: 24,
      selected: 0,
      language: 'en',
    });
    expect(without).not.toContain('d delete');
  });
});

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

describe('deleting from the agent session dashboard', () => {
  const deletable: AgentSessionRow[] = [
    { ...rows[0], transcriptPath: '/missing/a.jsonl' },
    {
      ...rows[1],
      status: 'inactive',
      source: 'saved',
      transcriptPath: '/missing/b.jsonl',
    },
  ];
  let restore: () => void;
  let output: string[];

  beforeEach(() => {
    restore = fakeTty();
    output = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    // A test that failed before Esc would leave the panel listening.
    process.stdin.emit('keypress', undefined, { name: 'c', ctrl: true });
    vi.useRealTimers();
    restore();
    vi.restoreAllMocks();
  });

  const press = (character: string | undefined, name?: string) =>
    process.stdin.emit('keypress', character, {
      name: name ?? character,
      ctrl: false,
      meta: false,
      shift: false,
    });
  const lastFrame = () =>
    (output.at(-1) ?? '').replace(
      new RegExp(String.raw`\x1b\[[0-9;?]*[A-Za-z]`, 'gu'),
      '',
    );

  async function open(
    deleteSession: (row: AgentSessionRow) => Promise<boolean>,
    listing: () => AgentSessionRow[] = () => deletable,
  ) {
    const result = runAgentSessionDashboard(
      async () => listing().map((row) => ({ ...row })),
      'a',
      'dark',
      'en',
      undefined,
      { deleteSession },
    );
    await vi.waitFor(() => expect(output.length).toBeGreaterThan(0));
    // Wrapped: an async function returning the promise would wait for it.
    return { result };
  }

  it('deletes the selected session only after y confirms it', async () => {
    const deleteSession = vi.fn(async () => true);
    const { result } = await open(deleteSession);
    press('j', 'j');
    press('d', 'd');
    // At 80 columns the title gives way so the keys stay on screen.
    expect(lastFrame()).toContain('Delete "Revisar');
    expect(lastFrame()).toContain('y delete · other key cancels');
    expect(deleteSession).not.toHaveBeenCalled();
    press('y', 'y');
    await vi.waitFor(() => expect(lastFrame()).toContain('Session deleted.'));
    expect(deleteSession).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'b' }),
    );
    expect(lastFrame()).not.toContain('Revisar autenticação');
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });

  it('cancels on any other key and keeps the panel open on Esc', async () => {
    const deleteSession = vi.fn(async () => true);
    const { result } = await open(deleteSession);
    press('j', 'j');
    press(undefined, 'delete');
    expect(lastFrame()).toContain('This cannot be undone.');
    press(undefined, 'escape');
    expect(lastFrame()).not.toContain('This cannot be undone.');
    expect(lastFrame()).toContain('Revisar autenticação');
    press('n', 'n');
    expect(deleteSession).not.toHaveBeenCalled();
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });

  it('asks the rules again when the session changed during the question', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let listing = deletable;
    const deleteSession = vi.fn(async () => true);
    let reads = 0;
    const { result } = await open(deleteSession, () => {
      reads += 1;
      return listing;
    });
    press('j', 'j');
    press('d', 'd');
    expect(lastFrame()).toContain('This cannot be undone.');
    listing = [
      deletable[0],
      { ...deletable[1], source: 'direct', status: 'unknown' },
    ];
    vi.advanceTimersByTime(5_000);
    await vi.waitFor(() => expect(reads).toBe(2));
    await new Promise((resolve) => setImmediate(resolve));
    expect(lastFrame()).toContain('This cannot be undone.');
    press('y', 'y');
    expect(lastFrame()).toContain('open in another terminal');
    expect(deleteSession).not.toHaveBeenCalled();
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });

  it('names another terminal when the supervisor refuses an attached session', async () => {
    const deleteSession = vi.fn(async () => {
      throw Object.assign(new Error('attached'), { code: 'session_attached' });
    });
    const { result } = await open(deleteSession);
    press('j', 'j');
    press('d', 'd');
    press('y', 'y');
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('open in another terminal'),
    );
    expect(lastFrame()).toContain('Revisar autenticação');
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });

  it('keeps the keys visible when the title has no room', async () => {
    const columns = Object.getOwnPropertyDescriptor(process.stdout, 'columns');
    Object.defineProperty(process.stdout, 'columns', {
      configurable: true,
      value: 72,
    });
    try {
      const { result } = await open(vi.fn(async () => true));
      press('j', 'j');
      press('d', 'd');
      expect(lastFrame()).toContain('Delete "…"?');
      expect(lastFrame()).toContain('y delete · other key cancels');
      press('n', 'n');
      press(undefined, 'escape');
      await expect(result).resolves.toBeUndefined();
    } finally {
      if (columns) Object.defineProperty(process.stdout, 'columns', columns);
      else Reflect.deleteProperty(process.stdout, 'columns');
    }
  });

  it('refuses the current session without asking', async () => {
    const deleteSession = vi.fn(async () => true);
    const { result } = await open(deleteSession);
    press('d', 'd');
    expect(lastFrame()).toContain('The current session cannot be deleted.');
    press('y', 'y');
    expect(deleteSession).not.toHaveBeenCalled();
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });

  it('keeps the row and shows the error when the deletion fails', async () => {
    const deleteSession = vi.fn(async () => {
      throw new Error('locked');
    });
    const { result } = await open(deleteSession);
    press('j', 'j');
    press('d', 'd');
    press('y', 'y');
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('Could not delete the session: locked'),
    );
    expect(lastFrame()).toContain('Revisar autenticação');
    press(undefined, 'escape');
    await expect(result).resolves.toBeUndefined();
  });
});
