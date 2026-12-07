/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { Text, useIsScreenReaderEnabled } from 'ink';
import { render } from 'ink-testing-library';
import type { AgentTask } from '@organizaone/o1-code-core/agents/background-tasks.js';
import { initializeI18n } from '../../../i18n/index.js';
import { glyphs, setGlyphMode } from '../../glyphs.js';
import { AgentDashboard, type AgentDashboardProps } from './AgentDashboard.js';

vi.mock('ink', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ink')>();
  return { ...actual, useIsScreenReaderEnabled: vi.fn(() => false) };
});

function agent(id: string): AgentTask {
  return {
    id,
    agentId: id,
    kind: 'agent',
    description: 'Task ' + id,
    status: 'running',
    isBackgrounded: true,
    startTime: Date.now(),
    abortController: new AbortController(),
    outputFile: '/tmp/' + id + '.jsonl',
    outputOffset: 0,
    notified: false,
  };
}
function setup(overrides: Partial<AgentDashboardProps> = {}) {
  const entries = [agent('a'), agent('b'), agent('c')];
  const props: AgentDashboardProps = {
    entries,
    selectedEntry: entries[0]!,
    selectedIndex: 0,
    detailFocused: false,
    tab: 'summary',
    scrollOffset: 0,
    width: 80,
    height: 26,
    actionHints: ['x stop'],
    renderOtherDetail: () => <Text>Other task</Text>,
    ...overrides,
  };
  return render(<AgentDashboard {...props} />);
}
describe('AgentDashboard', () => {
  it('uses the compatibility completion glyph in its compact status summary', () => {
    setGlyphMode('compat');
    try {
      const completed = { ...agent('done'), status: 'completed' as const };
      const { lastFrame } = setup({
        width: 70,
        entries: [completed],
        selectedEntry: completed,
      });
      expect(lastFrame()).toContain('√ 1');
      expect(lastFrame()).not.toContain('✓');
    } finally {
      setGlyphMode('full');
    }
  });
  beforeAll(async () => {
    await initializeI18n('en');
  });
  it('pins the visible roster count above the lower border regardless of selected task', () => {
    const entries = Array.from({ length: 12 }, (_, index) =>
      agent(String(index)),
    );
    const { lastFrame, rerender } = setup({ entries });
    const countRow = () =>
      (lastFrame() ?? '')
        .split('\n')
        .findIndex((text) => text.includes('12 tasks'));
    const initialRow = countRow();
    expect(initialRow).toBe(22);
    rerender(
      <AgentDashboard
        entries={entries}
        selectedEntry={entries[11]!}
        selectedIndex={11}
        detailFocused={false}
        tab="summary"
        scrollOffset={0}
        width={80}
        height={26}
        actionHints={[]}
        renderOtherDetail={() => null}
      />,
    );
    expect(countRow()).toBe(initialRow);
    expect(lastFrame()).toContain('Task 11');
    expect(lastFrame()).not.toContain('choose');
  });
  it('shows the roster first on a narrow terminal and preserves tab choice when detail opens', () => {
    const list = setup({ width: 70 });
    expect(list.lastFrame()).not.toContain('No plan recorded');
    const detail = setup({ width: 70, detailFocused: true, tab: 'plan' });
    expect(detail.lastFrame()).toContain('Declared plan');
    expect(detail.lastFrame()).toContain('esc back to list');
    expect(detail.lastFrame()).not.toContain('Foco:');
  });
  it('leaves a complete blank row between tabs and section content', () => {
    const { lastFrame } = setup({ width: 80, detailFocused: true });
    const lines = (lastFrame() ?? '').split('\n');
    const tabs = lines.findIndex(
      (text) => text.includes('Summary') && text.includes('Details'),
    );
    expect(tabs).toBeGreaterThan(0);
    expect(lines[tabs + 1]?.replace(/[│\s]/g, '')).toBe('');
    expect(lines[tabs + 2]).toContain('Now');
  });
  it('keeps both primary detail shortcuts visible at the minimum supported width', () => {
    const { lastFrame } = setup({ width: 40, height: 12, detailFocused: true });
    const frame = lastFrame() ?? '';
    expect(frame).toContain('←→ tabs');
    expect(frame).toContain('esc back');
    expect(frame.split('\n').length).toBeLessThanOrEqual(12);
  });
  describe('activity progress spinner', () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.mocked(useIsScreenReaderEnabled).mockReturnValue(false);
    });
    const withActivities = (status: AgentTask['status']): AgentTask => ({
      ...agent('live'),
      status,
      recentActivities: [
        {
          name: 'read_file',
          description: 'done.ts',
          at: 1,
          status: 'completed',
        },
        { name: 'read_file', description: 'bad.ts', at: 2, status: 'failed' },
        { name: 'read_file', description: 'live.ts', at: 3, status: 'running' },
      ],
    });
    const progressLine = (frame: string, label: string) =>
      frame
        .split('\n')
        .filter((line) => line.includes(label))
        .at(-1) ?? '';
    // The first cell after the frame's left border and padding.
    const markerOf = (line: string) => line.replace(/^[│\s]*/, '').at(0);
    const show = (entry: AgentTask) =>
      setup({
        width: 80,
        entries: [entry],
        selectedEntry: entry,
        detailFocused: true,
        tab: 'activity',
      });

    it('animates the running item while the agent runs', () => {
      vi.useFakeTimers();
      const { lastFrame } = show(withActivities('running'));
      const frames = glyphs().spinnerFrames;
      const marker = () => markerOf(progressLine(lastFrame() ?? '', 'live.ts'));
      const first = marker();
      expect(frames).toContain(first);
      act(() => {
        vi.advanceTimersByTime(80);
      });
      const second = marker();
      expect(frames).toContain(second);
      expect(second).not.toBe(first);
    });

    it('animates nothing and schedules no timer once the agent stopped', () => {
      vi.useFakeTimers();
      const { lastFrame } = show(withActivities('cancelled'));
      const before = lastFrame() ?? '';
      expect(vi.getTimerCount()).toBe(0);
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(lastFrame()).toBe(before);
      for (const frame of glyphs().spinnerFrames)
        expect(progressLine(before, 'live.ts')).not.toContain(frame);
    });

    it('rests on the static dot under a screen reader', () => {
      vi.useFakeTimers();
      vi.mocked(useIsScreenReaderEnabled).mockReturnValue(true);
      const frame = show(withActivities('running')).lastFrame() ?? '';
      expect(markerOf(progressLine(frame, 'live.ts'))).toBe(glyphs().dot.at(0));
      expect(vi.getTimerCount()).toBe(0);
    });

    it('keeps the completed and failed markers', () => {
      const frame = show(withActivities('running')).lastFrame() ?? '';
      expect(markerOf(progressLine(frame, 'done.ts'))).toBe('✓');
      expect(markerOf(progressLine(frame, 'bad.ts'))).toBe('✕');
    });
  });
  it('shows a bounded resize notice when there is no space for detail and controls', () => {
    const { lastFrame } = setup({ width: 32, height: 8, detailFocused: true });
    expect(lastFrame()).toContain('Enlarge the terminal');
    expect((lastFrame() ?? '').split('\n').length).toBeLessThanOrEqual(8);
  });
});
