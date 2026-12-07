/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import readline from 'node:readline';
import stringWidth from 'string-width';
import type { AgentSessionRow, AgentSessionStatus } from './session-catalog.js';
import { loadAgentSessionExcerpt } from './session-catalog.js';
import { O1CodeDark } from '../ui/themes/o1-code-dark.js';
import { O1CodeLight } from '../ui/themes/o1-code-light.js';
import { themeManager } from '../ui/themes/theme-manager.js';
import { getDashboardCopy, type DashboardCopy } from './dashboard-copy.js';
import {
  agentSessionDeleteRefusal,
  type AgentSessionDeleteRefusal,
} from './session-delete.js';

const DELETE_PROMPT_TITLE_WIDTH = 40;

export interface AgentSessionDashboardOptions {
  /**
   * Deletes the row's session after the panel's confirmation; false when
   * there was nothing left to delete.
   */
  deleteSession?: (row: AgentSessionRow) => Promise<boolean>;
}

const CSI = '\x1b[';
function ansiColor(hex: string, background = false): string {
  if (process.env['NO_COLOR']) return '';
  const named: Record<string, number> = {
    black: 30,
    red: 31,
    green: 32,
    yellow: 33,
    blue: 34,
    magenta: 35,
    purple: 35,
    cyan: 36,
    white: 37,
    gray: 90,
    grey: 90,
    bluebright: 94,
  };
  const code = named[hex.toLowerCase()];
  if (code !== undefined) return `${CSI}${code + (background ? 10 : 0)}m`;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/iu.exec(hex);
  const normalized = short
    ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
    : hex;
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/iu.exec(normalized);
  if (!match) return '';
  return `${CSI}${background ? 48 : 38};2;${parseInt(match[1], 16)};${parseInt(match[2], 16)};${parseInt(match[3], 16)}m`;
}

export function dashboardColors(type: 'dark' | 'light', name?: string) {
  const builtIn = themeManager
    .getAvailableThemes()
    .some((candidate) => !candidate.isCustom && candidate.name === name);
  const theme =
    (builtIn ? themeManager.findThemeByName(name) : undefined) ??
    (type === 'light' ? O1CodeLight : O1CodeDark);
  const base =
    ansiColor(theme.semanticColors.background.primary, true) +
    ansiColor(theme.colors.Foreground);
  const terminalReset = process.env['NO_COLOR'] ? '' : `${CSI}0m`;
  return {
    base,
    terminalReset,
    reset: terminalReset + base,
    bold: process.env['NO_COLOR'] ? '' : `${CSI}1m`,
    selected:
      ansiColor(theme.extendedColors.ui.brand, true) +
      ansiColor(theme.semanticColors.background.primary),
    muted: ansiColor(theme.semanticColors.text.secondary),
    meta: ansiColor(theme.extendedColors.text.muted),
    accent: ansiColor(theme.semanticColors.text.accent),
    rule: ansiColor(theme.extendedColors.ui.separator),
  };
}

export type DashboardColors = ReturnType<typeof dashboardColors>;

export interface DashboardViewport {
  columns: number;
  rows: number;
  selected: number;
  search?: string;
  searchMode?: boolean;
  detailScroll?: number;
  detailFocused?: boolean;
  message?: string;
  /** Shows the delete shortcut. */
  canDelete?: boolean;
  /** A question that takes the whole footer, shortcuts included. */
  prompt?: string;
  theme?: 'dark' | 'light';
  themeName?: string;
  language?: string;
}

function groupSessionRows(rows: readonly AgentSessionRow[]): AgentSessionRow[] {
  const groups = new Map<string, AgentSessionRow[]>();
  for (const row of rows) {
    const group = groups.get(row.workspace) ?? [];
    group.push(row);
    groups.set(row.workspace, group);
  }
  return [...groups.values()].flat();
}

export function renderAgentSessionDashboard(
  allRows: readonly AgentSessionRow[],
  view: DashboardViewport,
): string {
  const width = Math.max(8, view.columns - 1);
  const color = dashboardColors(view.theme ?? 'dark', view.themeName);
  const copy = getDashboardCopy(view.language ?? 'en');
  const inner = width - 4;
  const bodyHeight = Math.max(1, view.rows - 4);
  const search = view.search ?? '';
  const rows = groupSessionRows(
    allRows.filter((row) =>
      `${row.title} ${row.workspace}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
    ),
  );
  const selected = Math.max(0, Math.min(view.selected, rows.length - 1));
  const split = view.columns >= 110;
  const rosterWidth = split ? Math.floor(inner * 0.59) : inner;
  const detailWidth = split ? inner - rosterWidth - 3 : inner;
  const statusWidth = rosterWidth >= 75 ? 13 : 9;
  const timeWidth = 5;
  const modelWidth = rosterWidth >= 60 ? 16 : 10;
  const gap = ' ';
  const titleWidth = Math.max(
    6,
    rosterWidth - statusWidth - timeWidth - modelWidth - 3,
  );
  const groups = new Map<
    string,
    Array<{ row: AgentSessionRow; index: number }>
  >();
  for (const [index, row] of rows.entries()) {
    const group = groups.get(row.workspace) ?? [];
    group.push({ row, index });
    groups.set(row.workspace, group);
  }
  const roster: Array<{ text: string; index?: number }> = [
    { text: '' },
    {
      text: `${color.meta}${pad(copy.task, titleWidth)}${gap}${pad(copy.status, statusWidth)}${gap}${pad(copy.time, timeWidth)}${gap}${pad(copy.model, modelWidth)}${color.reset}`,
    },
  ];
  for (const [workspace, entries] of groups) {
    roster.push({
      text: `${color.meta}${spread(workspace, String(entries.length), rosterWidth)}${color.reset}`,
    });
    for (const entry of entries) {
      const { row, index } = entry;
      const active = index === selected;
      const marker = row.current ? '●' : ' ';
      const label = statusLabel(row.status, statusWidth, copy);
      const title = pad(
        `${active ? '❯' : ' '} ${marker} ${row.title || copy.untitled}`,
        titleWidth,
      );
      const facts = `${pad(label, statusWidth)}${gap}${pad(shortAge(row.updatedAt, copy), timeWidth)}${gap}${pad(row.model ?? '—', modelWidth)}`;
      roster.push({
        text: active
          ? `${color.selected}${color.bold}${title}${gap}${facts}${color.reset}`
          : `${color.bold}${title}${color.reset}${gap}${color.muted}${facts}${color.reset}`,
        index,
      });
    }
    roster.push({ text: '' });
  }
  if (rows.length === 0) roster.push({ text: copy.noSessions });
  const selectedLine = Math.max(
    0,
    roster.findIndex((line) => line.index === selected),
  );
  const maxOffset = Math.max(0, roster.length - bodyHeight);
  const offset = Math.min(
    maxOffset,
    Math.max(0, selectedLine - bodyHeight + 3),
  );
  const visibleRoster = roster
    .slice(offset, offset + bodyHeight)
    .map((line) => line.text);
  const detail = rows[selected]
    ? detailLines(
        rows[selected],
        detailWidth,
        bodyHeight,
        view.detailScroll ?? 0,
        color,
        copy,
      )
    : [copy.noSessions];
  const counts = {
    working: rows.filter((row) => row.status === 'working').length,
    input: rows.filter((row) => row.status === 'needs_input').length,
    failed: rows.filter((row) => row.status === 'failed').length,
  };
  const overview =
    inner < 70
      ? `${rows.length} ${copy.conversations} · ${copy.workShort} ${counts.working} · ${copy.actionShort} ${counts.input} · ${copy.failShort} ${counts.failed}`
      : `${groups.size} ${copy.folders} · ${rows.length} ${copy.conversations} · ${copy.working.toLowerCase()} ${counts.working} · ${copy.action.toLowerCase()} ${counts.input} · ${copy.failShort} ${counts.failed}`;
  const lines = [
    `${color.bold}${copy.sessions}${color.reset} ${color.meta}· ${overview}${color.reset}`,
  ];
  for (let index = 0; index < bodyHeight; index++) {
    if (split) {
      lines.push(
        `${pad(visibleRoster[index] ?? '', rosterWidth)} ${color.rule}│${color.reset} ${pad(detail[index] ?? '', detailWidth)}`,
      );
    } else {
      lines.push(
        view.detailFocused
          ? (detail[index] ?? '')
          : (visibleRoster[index] ?? ''),
      );
    }
  }
  const baseShortcuts = split
    ? copy.shortcutsWide
    : view.detailFocused
      ? copy.shortcutsDetail
      : copy.shortcutsNarrow;
  const shortcuts = view.canDelete
    ? withDeleteShortcut(baseShortcuts, copy.deleteKey)
    : baseShortcuts;
  const searchHint =
    view.message ||
    (view.searchMode
      ? `${copy.search} ${search}▌`
      : search
        ? `${copy.filter} ${search}`
        : copy.pressSearch);
  lines.push(
    view.prompt
      ? `${color.bold}${view.prompt}${color.reset}`
      : spread(shortcuts, searchHint, inner),
  );
  return (
    color.base +
    [
      `╭${'─'.repeat(width - 2)}╮`,
      ...lines
        .slice(0, Math.max(0, view.rows - 2))
        .map((line) => frameLine(line, width)),
      `╰${'─'.repeat(width - 2)}╯`,
    ].join('\n') +
    color.terminalReset
  );
}

export async function runAgentSessionDashboard(
  loadRows: () => Promise<AgentSessionRow[]>,
  currentSessionId: string,
  theme: 'dark' | 'light' = 'dark',
  language = 'en',
  themeName?: string,
  options: AgentSessionDashboardOptions = {},
): Promise<string | undefined> {
  const stdin = process.stdin;
  const stdout = process.stdout;
  if (!stdin.isTTY || !stdout.isTTY || !stdin.setRawMode) {
    throw new Error('Agent sessions require an interactive terminal.');
  }
  let rows = groupSessionRows(await loadRows());
  let selected = Math.max(
    0,
    rows.findIndex((row) => row.sessionId === currentSessionId),
  );
  let search = '';
  let searchMode = false;
  let detailScroll = 0;
  let detailFocused = false;
  let message = '';
  let pendingDelete: AgentSessionRow | undefined;
  let deleting = false;
  let active = true;
  const { deleteSession } = options;
  const copy = getDashboardCopy(language);
  // The title gives way first, so the keys at the end of the question stay
  // on screen: the footer is the frame's width less its borders.
  const deletePrompt = (row: AgentSessionRow) => {
    const footerWidth = Math.max(8, (stdout.columns || 80) - 1) - 4;
    const room = footerWidth - visibleWidth(copy.deletePrompt) + 7;
    // Below 8 columns a title says nothing: an ellipsis keeps the keys.
    return copy.deletePrompt.replace('{title}', () =>
      truncate(
        row.title || copy.untitled,
        room >= 8 ? Math.min(DELETE_PROMPT_TITLE_WIDTH, room) : 1,
      ),
    );
  };
  const details = new Map<string, string | undefined>();
  const filtered = () =>
    rows.filter((row) =>
      `${row.title} ${row.workspace}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
    );
  const render = () => {
    const color = dashboardColors(theme, themeName);
    stdout.write(
      `${color.base}${CSI}H${CSI}2J${renderAgentSessionDashboard(rows, {
        columns: stdout.columns || 80,
        rows: stdout.rows || 24,
        selected,
        search,
        searchMode,
        detailScroll,
        detailFocused,
        message,
        canDelete: deleteSession !== undefined,
        ...(pendingDelete ? { prompt: deletePrompt(pendingDelete) } : {}),
        theme,
        themeName,
        language,
      })}`,
    );
  };
  const refreshDetail = () => {
    const row = filtered()[selected];
    if (!row || details.has(row.sessionId)) return;
    details.set(row.sessionId, undefined);
    void loadAgentSessionExcerpt(row)
      .then((excerpt) => {
        details.set(row.sessionId, excerpt);
        const current = rows.find((item) => item.sessionId === row.sessionId);
        if (current && excerpt) current.lastMessage = excerpt;
        if (active) render();
      })
      .catch(() => {});
  };
  readline.emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  stdout.write(`${CSI}?1049h${CSI}?25l`);
  render();
  refreshDetail();
  return new Promise<string | undefined>((resolve) => {
    let finished = false;
    let refreshing = false;
    const close = (target?: string) => {
      if (finished) return;
      finished = true;
      active = false;
      clearInterval(refreshTimer);
      stdout.off('resize', render);
      stdin.off('keypress', onKey);
      stdin.setRawMode?.(false);
      stdin.pause();
      stdout.write(
        `${dashboardColors(theme, themeName).terminalReset}${CSI}?25h${CSI}?1049l`,
      );
      resolve(target);
    };
    // A listing read before a deletion finished may still hold the deleted
    // row: results from an older generation are dropped.
    let generation = 0;
    const runDelete = async (target: AgentSessionRow) => {
      if (!deleteSession) return;
      deleting = true;
      message = copy.deleting;
      render();
      try {
        const removed = await deleteSession(target);
        generation += 1;
        details.delete(target.sessionId);
        rows = rows.filter((row) => row.sessionId !== target.sessionId);
        selected = Math.min(selected, Math.max(0, filtered().length - 1));
        detailScroll = 0;
        message = removed ? copy.deleted : copy.deleteMissing;
      } catch (error) {
        message =
          error instanceof Error &&
          'code' in error &&
          error.code === 'session_attached'
            ? copy.deleteElsewhere
            : copy.deleteFailed.replace('{error}', () =>
                error instanceof Error ? error.message : String(error),
              );
      } finally {
        deleting = false;
        if (!finished) {
          render();
          refreshDetail();
        }
      }
    };
    const onKey = (character: string, key: readline.Key) => {
      if (key.ctrl && key.name === 'c') return close();
      if (deleting) return;
      message = '';
      if (pendingDelete) {
        const pendingId = pendingDelete.sessionId;
        pendingDelete = undefined;
        if (character === 'y' || character === 'Y') {
          // The listing may have changed while the question was open: act on
          // the row as it is now, and ask its rules again.
          const target = rows.find((row) => row.sessionId === pendingId);
          const refusal = target
            ? agentSessionDeleteRefusal(target)
            : undefined;
          if (!target) message = copy.deleteMissing;
          else if (refusal) message = deleteRefusalMessage(refusal, copy);
          else {
            void runDelete(target);
            return;
          }
        }
        render();
        return;
      }
      if (searchMode) {
        if (key.name === 'escape' || key.name === 'return') searchMode = false;
        else if (key.name === 'backspace')
          search = [...search].slice(0, -1).join('');
        else if (character && !key.ctrl && !key.meta && character.length === 1)
          search += character;
        selected = 0;
        detailScroll = 0;
      } else if (key.name === 'escape' || key.name === 'left') {
        if (detailFocused) detailFocused = false;
        else return close();
      } else if (character === '/') {
        searchMode = true;
      } else if (key.name === 'up' || character === 'k') {
        selected = Math.max(0, selected - 1);
        detailScroll = 0;
      } else if (key.name === 'down' || character === 'j') {
        selected = Math.min(filtered().length - 1, selected + 1);
        detailScroll = 0;
      } else if (key.name === 'pageup' || key.name === 'pagedown') {
        detailScroll = Math.max(
          0,
          detailScroll + (key.name === 'pageup' ? -8 : 8),
        );
      } else if (character === ' ' && stdout.columns < 110) {
        detailFocused = !detailFocused;
      } else if (
        deleteSession &&
        (character === 'd' || key.name === 'delete')
      ) {
        const target = filtered()[selected];
        const refusal = target ? agentSessionDeleteRefusal(target) : undefined;
        if (target && refusal) {
          message = deleteRefusalMessage(refusal, copy);
        } else if (target) {
          pendingDelete = target;
        }
      } else if (key.name === 'return') {
        const target = filtered()[selected];
        if (target?.switchable) return close(target.sessionId);
        message = copy.unavailable;
      }
      render();
      refreshDetail();
    };
    const refreshTimer = setInterval(() => {
      if (refreshing || deleting) return;
      refreshing = true;
      const selectedId = filtered()[selected]?.sessionId;
      const startedAt = generation;
      void loadRows()
        .then((next) => {
          if (startedAt !== generation) return;
          rows = groupSessionRows(next);
          for (const row of rows) {
            const excerpt = details.get(row.sessionId);
            if (excerpt) row.lastMessage = excerpt;
          }
          selected = Math.max(
            0,
            filtered().findIndex((row) => row.sessionId === selectedId),
          );
          if (!finished) {
            render();
            refreshDetail();
          }
        })
        .catch(() => {})
        .finally(() => {
          refreshing = false;
        });
    }, 5000);
    stdout.on('resize', render);
    stdin.on('keypress', onKey);
  });
}

function withDeleteShortcut(shortcuts: string, deleteKey: string): string {
  const parts = shortcuts.split(' · ');
  parts.splice(Math.max(0, parts.length - 1), 0, deleteKey);
  return parts.join(' · ');
}

function deleteRefusalMessage(
  refusal: AgentSessionDeleteRefusal,
  copy: DashboardCopy,
): string {
  switch (refusal) {
    case 'current':
      return copy.deleteCurrent;
    case 'elsewhere':
      return copy.deleteElsewhere;
    default:
      return copy.deleteBusy;
  }
}

function detailLines(
  row: AgentSessionRow,
  width: number,
  height: number,
  scroll: number,
  color: DashboardColors,
  copy: DashboardCopy,
): string[] {
  const status = statusLabel(row.status, 16, copy);
  const heading = spread(
    `${color.selected} ${truncate(row.title || copy.untitled, Math.max(5, width - status.length - 3))} ${color.reset}`,
    `${color.selected} ${status} ${color.reset}`,
    width,
  );
  const content = [
    heading,
    '',
    `${color.accent}${copy.session}${color.reset}`,
    `${copy.folder}  ${row.workspace}`,
    `${copy.model}  ${row.model ?? '—'}`,
    `${copy.branch}  ${row.branch ?? '—'}`,
    `${copy.lastActivity}  ${shortAge(row.updatedAt, copy)}${row.current ? ` · ${copy.currentSession}` : ''}`,
    '',
    `${color.accent}${copy.summary}${color.reset}`,
    ...wrap(row.summary || row.title || copy.untitled, width),
    '',
    `${color.accent}${copy.now}${color.reset}`,
    ...wrap(
      row.status === 'working'
        ? copy.workProgress
        : row.status === 'needs_input'
          ? copy.waitingAction
          : row.status === 'failed'
            ? copy.sessionFailed
            : row.status === 'inactive'
              ? copy.savedLater
              : copy.waitingMessage,
      width,
    ),
    '',
    `${color.accent}${copy.lastMessage}${color.reset}`,
    ...wrap(row.lastMessage || row.summary || '—', width),
  ];
  const offset = Math.min(
    Math.max(0, scroll),
    Math.max(0, content.length - height),
  );
  return content.slice(offset, offset + height);
}

function statusLabel(
  status: AgentSessionStatus,
  width: number,
  copy: DashboardCopy,
): string {
  const labels: Record<AgentSessionStatus, string> = {
    working: `◌ ${copy.working}`,
    needs_input: `! ${copy.action}`,
    failed: `× ${copy.failed}`,
    idle: `○ ${copy.idle}`,
    inactive: `○ ${copy.inactive}`,
    unknown: `? ${copy.unknown}`,
  };
  return width < 11 && status === 'working'
    ? `◌ ${copy.workShort}`
    : labels[status];
}

function shortAge(timestamp: number, copy: DashboardCopy): string {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return copy.now.toLowerCase();
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / 1440)}d`;
}

function wrap(value: string, width: number): string[] {
  const result: string[] = [];
  let line = '';
  for (const word of value.split(/\s+/u)) {
    if (stringWidth(`${line} ${word}`) > width && line) {
      result.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) result.push(line);
  return result.length ? result : [''];
}

function pad(value: string, width: number): string {
  const clipped = truncate(value, width);
  return clipped + ' '.repeat(Math.max(0, width - visibleWidth(clipped)));
}

function truncate(value: string, width: number): string {
  if (width <= 0) return '';
  if (visibleWidth(value) <= width) return value;
  const plain = value.replace(new RegExp(String.raw`\x1b\[[0-9;]*m`, 'gu'), '');
  let result = '';
  for (const character of plain) {
    if (stringWidth(result + character) >= width) break;
    result += character;
  }
  return `${result}…`;
}

function visibleWidth(value: string): number {
  return stringWidth(
    value.replace(new RegExp(String.raw`\x1b\[[0-9;]*m`, 'gu'), ''),
  );
}

function spread(left: string, right: string, width: number): string {
  const clippedRight = truncate(right, Math.max(1, width - 4));
  const clippedLeft = truncate(
    left,
    Math.max(1, width - visibleWidth(clippedRight) - 1),
  );
  return `${clippedLeft}${' '.repeat(Math.max(1, width - visibleWidth(clippedLeft) - visibleWidth(clippedRight)))}${clippedRight}`;
}

function frameLine(value: string, width: number): string {
  return `│ ${pad(value, width - 4)} │`;
}
