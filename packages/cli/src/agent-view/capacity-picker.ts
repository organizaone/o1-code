/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import stringWidth from 'string-width';
import { t } from '../i18n/index.js';
import { COMPAT_GLYPHS, FULL_GLYPHS, resolveGlyphMode } from '../ui/glyphs.js';
import { dashboardColors } from './session-dashboard.js';

const CSI = '\x1b[';
const RESIDENT_PROCESS_STATES = new Set([
  'starting',
  'alive',
  'restarting',
  'hibernating',
]);

export interface CapacitySessionRow {
  sessionId: string;
  title: string;
  state: string;
  updatedAt: number;
  folder: string;
  openElsewhere: boolean;
}

export type CapacityPickerChoice =
  | { kind: 'stop'; sessionId: string; title: string }
  | { kind: 'direct' }
  | { kind: 'cancel' };

export interface CapacityPickerView {
  columns: number;
  rows: number;
  selected: number;
  limit?: number;
  allowDirect: boolean;
  message?: string;
  theme?: 'dark' | 'light';
  themeName?: string;
  now?: number;
}

/** Turns the supervisor's `list` result into the sessions that hold a slot. */
export function toCapacityRows(list: unknown): CapacitySessionRow[] {
  if (!Array.isArray(list)) return [];
  const rows: CapacitySessionRow[] = [];
  for (const snapshot of list) {
    if (!isRecord(snapshot) || !isRecord(snapshot['state'])) continue;
    const state = snapshot['state'];
    if (state['ownership'] !== 'managed') continue;
    const processState = stringField(state, 'processState');
    if (!processState || !RESIDENT_PROCESS_STATES.has(processState)) continue;
    const sessionId =
      stringField(snapshot, 'sessionId') ?? stringField(state, 'sessionId');
    if (!sessionId) continue;
    const activity = isRecord(snapshot['activity'])
      ? snapshot['activity']
      : undefined;
    const roster = isRecord(snapshot['rosterEntry'])
      ? snapshot['rosterEntry']
      : undefined;
    const launch = isRecord(snapshot['launch'])
      ? snapshot['launch']
      : undefined;
    const updated = Date.parse(
      (activity && stringField(activity, 'lastActivityAt')) ??
        stringField(state, 'updatedAt') ??
        '',
    );
    rows.push({
      sessionId,
      title: printable(
        (roster && stringField(roster, 'displayName')) ||
          (activity && stringField(activity, 'summary')) ||
          (launch && stringField(launch, 'initialPrompt')) ||
          '',
      ),
      state: stateLabel(processState, stringField(state, 'sessionState')),
      updatedAt: Number.isFinite(updated) ? updated : Date.now(),
      folder: printable(
        stringField(state, 'activeCwd') ??
          stringField(state, 'projectCwd') ??
          '',
      ),
      openElsewhere: state['attachState'] === 'attached',
    });
  }
  return rows;
}

/** Reads the theme the open sessions use, so the picker matches them. */
export function readCapacityTheme(list: unknown): {
  theme: 'dark' | 'light';
  themeName?: string;
  language?: string;
} {
  if (Array.isArray(list)) {
    for (const snapshot of list) {
      if (!isRecord(snapshot) || !isRecord(snapshot['activity'])) continue;
      const activity = snapshot['activity'];
      const theme = activity['theme'];
      if (theme !== 'dark' && theme !== 'light') continue;
      const themeName = stringField(activity, 'themeName');
      const language = stringField(activity, 'language');
      return {
        theme,
        ...(themeName ? { themeName } : {}),
        ...(language ? { language } : {}),
      };
    }
  }
  return { theme: 'dark' };
}

/** Reads the limit from the supervisor's capacity message, if present. */
export function readCapacityLimit(error: unknown): number | undefined {
  const message = error instanceof Error ? error.message : '';
  const match = /\((\d+) managed workers?\)/u.exec(message);
  return match ? Number(match[1]) : undefined;
}

export function capacityReachedMessage(limit: number | undefined): string {
  return limit
    ? t(
        'Could not open a new session: the limit of {{limit}} managed sessions is reached. Close a session in another window, or raise the limit with O1CODE_MAX_MANAGED_SESSIONS (1 to 8).',
        { limit: String(limit) },
      )
    : t(
        'Could not open a new session: the limit of managed sessions is reached. Close a session in another window, or raise the limit with O1CODE_MAX_MANAGED_SESSIONS (1 to 8).',
      );
}

export function renderCapacityPicker(
  sessions: readonly CapacitySessionRow[],
  view: CapacityPickerView,
): string {
  const width = Math.max(20, view.columns - 1);
  const inner = width - 4;
  const color = dashboardColors(view.theme ?? 'dark', view.themeName);
  // Runs before the settings load, so the glyph mode comes from the terminal.
  const compat =
    resolveGlyphMode(undefined, process.env, process.platform) === 'compat';
  const arrow = (compat ? COMPAT_GLYPHS : FULL_GLYPHS).prompt;
  const frame = compat
    ? { topLeft: '┌', topRight: '┐', bottomLeft: '└', bottomRight: '┘' }
    : { topLeft: '╭', topRight: '╮', bottomLeft: '╰', bottomRight: '╯' };
  const now = view.now ?? Date.now();
  const optionCount = sessions.length + (view.allowDirect ? 1 : 0);
  const selected = Math.max(0, Math.min(view.selected, optionCount - 1));
  const stateWidth = Math.min(18, Math.max(8, Math.floor(inner * 0.18)));
  const ageWidth = 5;
  const elsewhere = t('open in another window');
  // The mark gets its own column: it is the cue that closing the row ends a
  // session the user is looking at, so a long folder must not push it out.
  const markWidth = sessions.some((row) => row.openElsewhere)
    ? Math.min(stringWidth(elsewhere), Math.floor(inner * 0.3))
    : 0;
  const fixed = 2 + stateWidth + ageWidth + markWidth + (markWidth ? 4 : 3);
  const titleWidth = Math.max(6, Math.floor((inner - fixed) * 0.55));
  const folderWidth = Math.max(4, inner - fixed - titleWidth);
  const lines: string[] = [
    `${color.bold}${
      view.limit
        ? t('Session limit reached (limit: {{limit}})', {
            limit: String(view.limit),
          })
        : t('Session limit reached')
    }${color.reset}`,
    '',
    ...wrap(
      view.allowDirect
        ? t(
            'Choose a session to close and open a new one in its place, or open a direct session without session switching.',
          )
        : t('Choose a session to close and open a new one in its place.'),
      inner,
    ).map((line) => `${color.muted}${line}${color.reset}`),
    '',
  ];
  const firstRowLine = lines.length;
  if (sessions.length === 0) {
    lines.push(
      `${color.meta}${t('The open sessions could not be listed.')}${color.reset}`,
    );
  }
  sessions.forEach((row, index) => {
    const active = index === selected;
    const marker = active ? arrow : ' ';
    const title = fit(row.title || t('Untitled session'), titleWidth);
    const facts = `${fit(row.state, stateWidth)} ${fit(age(row.updatedAt, now), ageWidth)}`;
    const mark = markWidth
      ? ` ${fit(row.openElsewhere ? elsewhere : '', markWidth)}`
      : '';
    const folder = fitStart(row.folder, folderWidth);
    lines.push(
      active
        ? `${color.selected}${color.bold}${marker} ${title} ${facts}${mark} ${folder}${color.reset}`
        : `${color.bold}${marker} ${title}${color.reset} ${color.muted}${facts}${color.reset}${color.accent}${mark}${color.reset} ${color.meta}${folder}${color.reset}`,
    );
  });
  if (view.allowDirect) {
    const active = selected === sessions.length;
    const text = `${active ? arrow : ' '} ${t('Open a direct session (no session switching)')}`;
    lines.push('');
    lines.push(
      active
        ? `${color.selected}${color.bold}${fit(text, inner)}${color.reset}`
        : `${color.accent}${text}${color.reset}`,
    );
  }
  const bodyHeight = Math.max(1, view.rows - 4);
  const footer = spread(
    t('↑↓ move · enter choose · esc cancel'),
    view.message ?? '',
    // Slack for the ambiguous-width arrows and dots some terminals draw wide.
    inner - 3,
  );
  // Keep the selection in view when the terminal is shorter than the list.
  const selectedLine =
    selected < sessions.length ? firstRowLine + selected : lines.length - 1;
  const offset = Math.max(
    0,
    Math.min(lines.length - bodyHeight, selectedLine - bodyHeight + 1),
  );
  const body = lines.slice(offset, offset + bodyHeight);
  while (body.length < bodyHeight) body.push('');
  return (
    color.base +
    [
      `${frame.topLeft}${'─'.repeat(width - 2)}${frame.topRight}`,
      ...[...body, `${color.meta}${footer}${color.reset}`].map(
        (line) => `│ ${fit(line, inner)} │`,
      ),
      `${frame.bottomLeft}${'─'.repeat(width - 2)}${frame.bottomRight}`,
    ].join('\n') +
    color.terminalReset
  );
}

export function canRunCapacityPicker(): boolean {
  return Boolean(
    process.stdin.isTTY && process.stdout.isTTY && process.stdin.setRawMode,
  );
}

export async function runCapacityPicker(
  sessions: readonly CapacitySessionRow[],
  options: Omit<CapacityPickerView, 'columns' | 'rows' | 'selected'>,
): Promise<CapacityPickerChoice> {
  const stdin = process.stdin;
  const stdout = process.stdout;
  const optionCount = sessions.length + (options.allowDirect ? 1 : 0);
  if (!canRunCapacityPicker() || optionCount === 0) return { kind: 'cancel' };
  let selected = 0;
  let message = options.message;
  // Every row is padded to full width, so a redraw only clears on resize.
  const render = (clear = false) => {
    stdout.write(
      `${dashboardColors(options.theme ?? 'dark', options.themeName).base}${CSI}H${clear ? `${CSI}2J` : ''}${renderCapacityPicker(
        sessions,
        {
          ...options,
          columns: stdout.columns || 80,
          rows: stdout.rows || 24,
          selected,
          ...(message ? { message } : {}),
        },
      )}`,
    );
  };
  return new Promise<CapacityPickerChoice>((resolve, reject) => {
    let finished = false;
    const restore = () => {
      if (escapeTimer) clearTimeout(escapeTimer);
      stdout.off('resize', onResize);
      stdin.off('data', onData);
      stdin.setRawMode?.(false);
      stdin.pause();
      stdout.write(
        `${dashboardColors(options.theme ?? 'dark', options.themeName).terminalReset}${CSI}?25h${CSI}?1049l`,
      );
    };
    const close = (choice: CapacityPickerChoice) => {
      if (finished) return;
      finished = true;
      restore();
      resolve(choice);
    };
    const fail = (error: unknown) => {
      if (finished) return;
      finished = true;
      restore();
      reject(error);
    };
    const onResize = () => {
      try {
        render(true);
      } catch (error) {
        fail(error);
      }
    };
    // Raw bytes, not readline's keypress decoder: that decoder cannot be
    // removed from stdin, and a direct session starts Ink on the same stdin
    // right after this picker closes.
    const openedAt = Date.now();
    let pending = '';
    let escapeTimer: NodeJS.Timeout | undefined;
    const onData = (data: Buffer | string) => {
      if (escapeTimer) clearTimeout(escapeTimer);
      escapeTimer = undefined;
      const chunk = pending + data.toString();
      pending = '';
      // Input typed before the picker opened (an impatient Enter while a
      // session was closing) must not choose a row the user has not seen.
      if (Date.now() - openedAt < INPUT_SETTLE_MS) return;
      if (chunk.endsWith('\x1b') && !chunk.endsWith('\x1b\x1b')) {
        pending = chunk;
        escapeTimer = setTimeout(() => {
          escapeTimer = undefined;
          const held = pending;
          pending = '';
          handle(held);
        }, ESCAPE_WAIT_MS);
        return;
      }
      handle(chunk);
    };
    const handle = (chunk: string) => {
      // A paste or a burst of typed-ahead keys never closes a session.
      if (isBurst(chunk)) return;
      try {
        for (const key of decodeKeys(chunk)) {
          message = undefined;
          if (key === 'cancel') return close({ kind: 'cancel' });
          if (key === 'up') selected = Math.max(0, selected - 1);
          else if (key === 'down')
            selected = Math.min(optionCount - 1, selected + 1);
          else if (key === 'enter') {
            const row = sessions[selected];
            return close(
              row
                ? {
                    kind: 'stop',
                    sessionId: row.sessionId,
                    title: row.title || t('Untitled session'),
                  }
                : { kind: 'direct' },
            );
          }
        }
        render();
      } catch (error) {
        fail(error);
      }
    };
    try {
      stdin.setRawMode(true);
      stdin.resume();
      stdout.write(`${CSI}?1049h${CSI}?25l`);
      stdout.on('resize', onResize);
      stdin.on('data', onData);
      render(true);
    } catch (error) {
      fail(error);
    }
  });
}

type PickerKey = 'up' | 'down' | 'enter' | 'cancel';

const INPUT_SETTLE_MS = 150;
const ESCAPE_WAIT_MS = 50;

const ARROW_KEY = new RegExp(String.raw`^\x1b(?:\[|O)([AB])`, 'u');
// CSI and SS3 sequences, and Alt+key (ESC then one character, ESC included).
const OTHER_SEQUENCE = new RegExp(
  String.raw`^\x1b(?:\[[0-9;?]*[\x20-\x2f]*[\x40-\x7e]|O.|[^\[O])`,
  'u',
);

/**
 * Decodes the keys the picker uses from a raw terminal chunk. Only a lone
 * ESC is Esc; the caller holds one that ends a chunk, since the rest of an
 * escape sequence can arrive in the next chunk.
 */
export function decodeKeys(chunk: string): PickerKey[] {
  const keys: PickerKey[] = [];
  let index = 0;
  while (index < chunk.length) {
    const rest = chunk.slice(index);
    const arrow = ARROW_KEY.exec(rest);
    if (arrow) {
      keys.push(arrow[1] === 'A' ? 'up' : 'down');
      index += arrow[0].length;
      continue;
    }
    const other = OTHER_SEQUENCE.exec(rest);
    if (other) {
      index += other[0].length;
      continue;
    }
    const character = chunk[index];
    if (character === '\x1b' || character === '\x03') keys.push('cancel');
    else if (character === '\r' || character === '\n') keys.push('enter');
    else if (character === 'k') keys.push('up');
    else if (character === 'j') keys.push('down');
    index += 1;
  }
  return keys;
}

/** A chunk that is more than one keypress: pasted or typed ahead text. */
export function isBurst(chunk: string): boolean {
  if (decodeKeys(chunk).length > 1) return true;
  const plain = chunk.replace(ESCAPE_SEQUENCES, '');
  return [...plain].some(
    (character) => !['\x1b', '\x03', '\r', '\n', 'j', 'k'].includes(character),
  );
}

const ESCAPE_SEQUENCES = new RegExp(
  String.raw`\x1b(?:\[[0-9;?]*[\x20-\x2f]*[\x40-\x7e]|O.)`,
  'gu',
);

function stateLabel(processState: string, sessionState: string | undefined) {
  if (sessionState === 'stopped') return t('Closing');
  if (processState === 'starting') return t('Starting');
  if (processState === 'restarting') return t('Restarting');
  if (processState === 'hibernating') return t('Hibernating');
  switch (sessionState) {
    case 'working':
      return t('Working');
    case 'needs_input':
      return t('Needs you');
    case 'failed':
      return t('Failed');
    default:
      return t('Idle');
  }
}

function age(timestamp: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / 1440)}d`;
}

const ANSI = new RegExp(String.raw`\x1b\[[0-9;?]*[A-Za-z]`, 'gu');

function visibleWidth(value: string): number {
  return stringWidth(value.replace(ANSI, ''));
}

function fit(value: string, width: number): string {
  if (width <= 0) return '';
  if (visibleWidth(value) <= width) {
    return value + ' '.repeat(width - visibleWidth(value));
  }
  // ASCII, not '…': an ambiguous-width glyph can take two columns and wrap a
  // row that is already as wide as the terminal.
  const room = width - ELLIPSIS.length;
  let result = '';
  for (const character of value.replace(ANSI, '')) {
    if (stringWidth(result + character) > room) break;
    result += character;
  }
  result = width > ELLIPSIS.length ? result + ELLIPSIS : result;
  return result + ' '.repeat(Math.max(0, width - stringWidth(result)));
}

const ELLIPSIS = '...';

function spread(left: string, right: string, width: number): string {
  if (!right) return fit(left, width);
  const rightText = fit(
    right,
    Math.min(visibleWidth(right), Math.max(1, width - 4)),
  );
  const leftText = fit(left, Math.max(1, width - visibleWidth(rightText) - 1));
  return `${leftText.trimEnd()}${' '.repeat(Math.max(1, width - visibleWidth(leftText.trimEnd()) - visibleWidth(rightText)))}${rightText}`;
}

function wrap(value: string, width: number): string[] {
  const result: string[] = [];
  let line = '';
  for (const word of value.split(/\s+/u)) {
    if (line && stringWidth(`${line} ${word}`) > width) {
      result.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) result.push(line);
  return result;
}

const CONTROL_CHARACTERS = new RegExp(
  String.raw`[\u0000-\u001f\u007f-\u009f]+`,
  'gu',
);

/** Session text is written raw to the terminal: drop control characters. */
function printable(value: string): string {
  return value.replace(CONTROL_CHARACTERS, ' ').replace(/\s+/gu, ' ').trim();
}

/** Like fit, but drops the start: the end of a path names the folder. */
function fitStart(value: string, width: number): string {
  if (width <= 0) return '';
  if (stringWidth(value) <= width) return fit(value, width);
  const characters = [...value];
  let result = '';
  for (let index = characters.length - 1; index >= 0; index--) {
    if (stringWidth(characters[index] + result) > width - ELLIPSIS.length)
      break;
    result = characters[index] + result;
  }
  return fit(`${ELLIPSIS}${result}`, width);
}

function stringField(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
