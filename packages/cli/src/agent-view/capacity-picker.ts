/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import readline from 'node:readline';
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
      title:
        (roster && stringField(roster, 'displayName')) ||
        (activity && stringField(activity, 'summary')) ||
        (launch && stringField(launch, 'initialPrompt')?.split('\n')[0]) ||
        '',
      state: stateLabel(processState, stringField(state, 'sessionState')),
      updatedAt: Number.isFinite(updated) ? updated : Date.now(),
      folder:
        stringField(state, 'activeCwd') ??
        stringField(state, 'projectCwd') ??
        '',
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
  const arrow = (
    resolveGlyphMode(undefined, process.env, process.platform) === 'compat'
      ? COMPAT_GLYPHS
      : FULL_GLYPHS
  ).prompt;
  const now = view.now ?? Date.now();
  const optionCount = sessions.length + (view.allowDirect ? 1 : 0);
  const selected = Math.max(0, Math.min(view.selected, optionCount - 1));
  const limit = view.limit ?? sessions.length;
  const stateWidth = Math.min(18, Math.max(8, Math.floor(inner * 0.18)));
  const ageWidth = 5;
  const titleWidth = Math.max(
    8,
    Math.floor((inner - stateWidth - ageWidth) * 0.45),
  );
  const folderWidth = Math.max(
    4,
    inner - 4 - titleWidth - stateWidth - ageWidth - 3,
  );
  const lines: string[] = [
    `${color.bold}${t('Session limit reached ({{limit}} open sessions)', { limit: String(limit) })}${color.reset}`,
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
  sessions.forEach((row, index) => {
    const active = index === selected;
    const marker = active ? arrow : ' ';
    const title = row.title || t('Untitled session');
    const note = row.openElsewhere ? ` · ${t('open in another window')}` : '';
    const text = `${marker} ${fit(title, titleWidth)} ${fit(row.state, stateWidth)} ${fit(age(row.updatedAt, now), ageWidth)} ${fit(`${row.folder}${note}`, folderWidth)}`;
    lines.push(
      active
        ? `${color.selected}${color.bold}${text}${color.reset}`
        : `${color.bold}${fit(`${marker} ${title}`, titleWidth + 2)}${color.reset} ${color.muted}${fit(row.state, stateWidth)} ${fit(age(row.updatedAt, now), ageWidth)}${color.reset} ${color.meta}${fit(`${row.folder}${note}`, folderWidth)}${color.reset}`,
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
    inner,
  );
  const body = lines.slice(0, bodyHeight);
  while (body.length < bodyHeight) body.push('');
  return (
    color.base +
    [
      `╭${'─'.repeat(width - 2)}╮`,
      ...[...body, `${color.meta}${footer}${color.reset}`].map(
        (line) => `│ ${fit(line, inner)} │`,
      ),
      `╰${'─'.repeat(width - 2)}╯`,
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
  const render = () => {
    stdout.write(
      `${dashboardColors(options.theme ?? 'dark', options.themeName).base}${CSI}H${CSI}2J${renderCapacityPicker(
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
  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  stdout.write(`${CSI}?1049h${CSI}?25l`);
  render();
  return new Promise<CapacityPickerChoice>((resolve) => {
    const close = (choice: CapacityPickerChoice) => {
      stdout.off('resize', render);
      stdin.off('keypress', onKey);
      stdin.setRawMode?.(false);
      stdin.pause();
      stdout.write(
        `${dashboardColors(options.theme ?? 'dark', options.themeName).terminalReset}${CSI}?25h${CSI}?1049l`,
      );
      resolve(choice);
    };
    const onKey = (character: string, key: readline.Key) => {
      message = undefined;
      if ((key.ctrl && key.name === 'c') || key.name === 'escape') {
        return close({ kind: 'cancel' });
      }
      if (key.name === 'up' || character === 'k') {
        selected = Math.max(0, selected - 1);
      } else if (key.name === 'down' || character === 'j') {
        selected = Math.min(optionCount - 1, selected + 1);
      } else if (key.name === 'return') {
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
      render();
    };
    stdout.on('resize', render);
    stdin.on('keypress', onKey);
  });
}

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
  let result = '';
  for (const character of value.replace(ANSI, '')) {
    if (stringWidth(result + character) >= width) break;
    result += character;
  }
  result += '…';
  return result + ' '.repeat(Math.max(0, width - stringWidth(result)));
}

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
