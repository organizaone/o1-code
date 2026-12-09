/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import {
  RunBudgetReminders,
  type RunBudgetSnapshot,
} from './run-budget-reminders.js';

const idle: RunBudgetSnapshot = {
  turnsUsed: 1,
  maxTurns: -1,
  elapsedMs: 0,
  maxDurationMs: -1,
  promptTokens: 0,
  compactionWarnTokens: 140_000,
  compactionAutoTokens: 160_000,
};

describe('RunBudgetReminders', () => {
  it('says nothing without limits or pressure', () => {
    const reminders = new RunBudgetReminders();
    expect(reminders.take(idle)).toEqual([]);
    expect(reminders.take({ ...idle, turnsUsed: 500 })).toEqual([]);
  });

  describe('turns', () => {
    it('reminds once when a quarter of the turns is left, then on the last', () => {
      const reminders = new RunBudgetReminders();
      const at = (turnsUsed: number) =>
        reminders.take({ ...idle, maxTurns: 20, turnsUsed });

      expect(at(14)).toEqual([]);
      const quarter = at(15);
      expect(quarter).toHaveLength(1);
      expect(quarter[0]).toContain('5 of the 20 turns');
      expect(at(16)).toEqual([]);
      expect(at(19)).toEqual([]);
      const last = at(20);
      expect(last).toHaveLength(1);
      expect(last[0]).toContain('last turn');
      expect(at(21)).toEqual([]);
    });

    it('goes straight to the last-turn reminder on a tiny budget', () => {
      const reminders = new RunBudgetReminders();
      expect(reminders.take({ ...idle, maxTurns: 2, turnsUsed: 1 })).toEqual(
        [],
      );
      expect(
        reminders.take({ ...idle, maxTurns: 2, turnsUsed: 2 })[0],
      ).toContain('last turn');
    });
  });

  describe('time', () => {
    const minutes = 60_000;
    it('reminds at half, three quarters and ninety percent, once each', () => {
      const reminders = new RunBudgetReminders();
      const at = (elapsedMs: number) =>
        reminders.take({ ...idle, maxDurationMs: 20 * minutes, elapsedMs });

      expect(at(9 * minutes)).toEqual([]);
      expect(at(10 * minutes)[0]).toMatch(/^50% .*10m of 20m remain/);
      expect(at(11 * minutes)).toEqual([]);
      expect(at(15 * minutes)[0]).toMatch(/^75% .*pace the remaining work/);
      const last = at(18 * minutes);
      expect(last[0]).toMatch(/^90% .*2m of 20m remain.*wrap up now/);
      expect(at(19 * minutes)).toEqual([]);
    });

    it('reports only the furthest stage when several pass at once', () => {
      const reminders = new RunBudgetReminders();
      const out = reminders.take({
        ...idle,
        maxDurationMs: 10 * minutes,
        elapsedMs: 8 * minutes,
      });
      expect(out).toHaveLength(1);
      expect(out[0]).toMatch(/^75%/);
    });
  });

  describe('context', () => {
    it('reminds once near compaction and again after the next one', () => {
      const reminders = new RunBudgetReminders();
      const at = (promptTokens: number) =>
        reminders.take({ ...idle, promptTokens });

      expect(at(100_000)).toEqual([]);
      expect(at(145_000)[0]).toContain('summarized automatically');
      expect(at(150_000)).toEqual([]);
      // Compaction ran: the prompt shrank below the warning tier.
      expect(at(40_000)).toEqual([]);
      expect(at(141_000)).toHaveLength(1);
    });

    it('stays quiet once compaction is due anyway', () => {
      const reminders = new RunBudgetReminders();
      expect(reminders.take({ ...idle, promptTokens: 170_000 })).toEqual([]);
    });
  });
});
