/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'ink-testing-library';
import stripAnsi from 'strip-ansi';
import { ApprovalMode } from '@organizaone/o1-code-core/config/approval-mode.js';
import { setLanguageAsync } from '../../i18n/index.js';
import {
  GitZone,
  ModelQuotaZone,
  ModeZone,
  REASONING_DEFAULT,
  UsageZone,
  formatTokens,
  formatTurnTime,
} from './footer-zones.js';

const VS15 = String.fromCharCode(0xfe0e);
const text = (node: React.ReactElement) =>
  stripAnsi(render(node).lastFrame() ?? '').replaceAll(VS15, '');
const inlineText = (node: React.ReactElement) =>
  text(node)
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .join(' ');

describe('footer zones', () => {
  it('formats turn time and tokens', () => {
    expect([0, 8, 59, 60, 182].map(formatTurnTime)).toEqual([
      '0s',
      '8s',
      '59s',
      '1m 00s',
      '3m 02s',
    ]);
    expect(
      [0, 950, 999, 1000, 12_400, 999_995, 1_200_000, 422_582_412].map(
        formatTokens,
      ),
    ).toEqual([
      '0',
      '950',
      '999',
      '1.00K',
      '12.40K',
      '1.00M',
      '1.20M',
      '422.58M',
    ]);
    expect(formatTokens(3_456_789_012)).toBe('3.46B');
  });

  it("writes token counts with the locale's separator and suffixes", async () => {
    await setLanguageAsync('pt');
    try {
      expect([12_400, 422_582_412, 1_200_000_000].map(formatTokens)).toEqual([
        '12,40 mil',
        '422,58 Mi',
        '1,20 Bi',
      ]);
    } finally {
      await setLanguageAsync('en');
    }
  });

  it('shows the effort without a label from the compact tier up', () => {
    const props = {
      mode: ApprovalMode.AUTO,
      model: 'glm-5.3',
      reasoning: 'high',
    } as const;
    expect(text(<ModeZone tier="full" {...props} />)).toBe(
      '● AUTO │ glm-5.3 · high',
    );
    expect(text(<ModeZone tier="medium" {...props} />)).toBe(
      '● AUTO │ glm-5.3 · high',
    );
    expect(text(<ModeZone tier="compact" {...props} />)).toBe(
      '● AUTO │ glm-5.3 · high',
    );
    expect(text(<ModeZone tier="minimal" {...props} />)).toBe(
      '● AUTO │ glm-5.3',
    );
    expect(
      text(
        <ModeZone
          tier="full"
          mode={ApprovalMode.DEFAULT}
          model="m"
          reasoning={false}
          safeMode
        />,
      ),
    ).toBe('● DEFAULT │ m · off · Safe Mode');
    expect(
      text(
        <ModeZone
          tier="full"
          mode={ApprovalMode.DEFAULT}
          model="m"
          reasoning={REASONING_DEFAULT}
        />,
      ),
    ).toBe('● DEFAULT │ m · default');
  });

  it('localizes effort values without a reasoning label', async () => {
    await setLanguageAsync('pt');
    try {
      const props = {
        tier: 'full',
        mode: ApprovalMode.AUTO,
        model: 'm',
      } as const;
      expect(text(<ModeZone {...props} reasoning="high" />)).toBe(
        '● AUTO │ m · alto',
      );
      expect(text(<ModeZone {...props} reasoning={false} />)).toBe(
        '● AUTO │ m · desativado',
      );
      expect(text(<ModeZone {...props} reasoning={REASONING_DEFAULT} />)).toBe(
        '● AUTO │ m · padrão',
      );
    } finally {
      await setLanguageAsync('en');
    }
  });

  it('names the Summary display mode from the compact tier up', () => {
    const props = {
      mode: ApprovalMode.DEFAULT,
      model: 'm',
      reasoning: 'high',
    } as const;
    expect(text(<ModeZone tier="full" {...props} summaryMode />)).toBe(
      '● DEFAULT │ m · high · summary',
    );
    expect(text(<ModeZone tier="compact" {...props} summaryMode />)).toBe(
      '● DEFAULT │ m · high · summary',
    );
    expect(text(<ModeZone tier="minimal" {...props} summaryMode />)).toBe(
      '● DEFAULT │ m',
    );
    expect(text(<ModeZone tier="full" {...props} />)).toBe(
      '● DEFAULT │ m · high',
    );
  });

  it('shows the branch and the diff, and nothing without a branch', () => {
    expect(
      text(
        <GitZone branch="main" diff={{ linesAdded: 31, linesRemoved: 6 }} />,
      ),
    ).toBe('⎇ main +31 -6');
    expect(text(<GitZone branch="main" diff={null} />)).toBe('⎇ main');
    expect(
      text(<GitZone branch="main" diff={{ linesAdded: 0, linesRemoved: 0 }} />),
    ).toBe('⎇ main');
    expect(text(<GitZone diff={null} />)).toBe('');
  });

  it('shows usage, idle dashes and the request status', () => {
    expect(
      text(
        <UsageZone
          tier="full"
          contextPercent={81}
          tokens={422_582_412}
          turnStartedAt={Date.now() - 182_000}
          status="online"
        />,
      ),
    ).toBe('▰▰▰▰▰▱ 81% ctx · 422.58M tok · 3m 02s · ● online');
    expect(
      text(<UsageZone tier="medium" contextPercent={0} status="online" />),
    ).toBe('0% ctx · — tok · — · ● online');
    expect(
      text(<UsageZone tier="full" contextPercent={5} status="failed" />),
    ).toContain('● failed');
    expect(
      text(<UsageZone tier="minimal" contextPercent={5} status="none" />),
    ).toBe('5% ctx · — · ○');
    expect(
      text(
        <UsageZone
          tier="medium"
          contextPercent={42}
          status="online"
          modelQuota={{
            fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 25 },
            weekly: { id: 'weekly', name: 'Weekly', usedPercent: 84 },
          }}
        />,
      ),
    ).toBe('42% ctx · 5h 75% · ! Weekly 16% remaining · — tok · — · ● online');
  });

  it("shows the session's Copilot AI Credits in place of the tokens, marked when partial, with the locale's decimal separator", async () => {
    expect(
      text(
        <UsageZone
          tier="medium"
          contextPercent={10}
          tokens={12_400}
          status="online"
          aiCredits={{ nano: 420_000_000, partial: false }}
        />,
      ),
    ).toBe('10% ctx · 0.420 AIC · — · ● online');
    expect(
      text(
        <UsageZone
          tier="medium"
          contextPercent={10}
          status="online"
          aiCredits={{ nano: 1_234_567_890, partial: true }}
        />,
      ),
    ).toBe('10% ctx · ≥1.235 AIC · — · ● online');
    await setLanguageAsync('pt');
    try {
      expect(
        text(
          <UsageZone
            tier="medium"
            contextPercent={10}
            status="online"
            aiCredits={{ nano: 22_697_535_000, partial: true }}
          />,
        ),
      ).toBe('10% ctx · ≥22,698 AIC · — · ● online');
    } finally {
      await setLanguageAsync('en');
    }
    expect(
      text(
        <UsageZone
          tier="minimal"
          contextPercent={10}
          status="online"
          aiCredits={{ nano: 420_000_000, partial: false }}
        />,
      ),
    ).toBe('10% ctx · — · ●');
  });

  it('shows only API-reported percentages without a reset countdown', () => {
    const normal = inlineText(
      <ModelQuotaZone
        quota={{
          fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 42 },
          weekly: { id: 'weekly', name: 'Weekly', usedPercent: 75 },
        }}
      />,
    );
    expect(normal).toBe('· 5h 58%');

    const lowWeekly = inlineText(
      <ModelQuotaZone
        quota={{
          fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 42 },
          weekly: { id: 'weekly', name: 'Weekly', usedPercent: 84 },
        }}
      />,
    );
    expect(lowWeekly).toBe('· 5h 58% · ! Weekly 16% remaining');

    expect(
      inlineText(
        <ModelQuotaZone
          quota={{
            fiveHour: { id: 'five_hour', name: '5-hour' },
            weekly: { id: 'weekly', name: 'Weekly', usedPercent: null },
          }}
        />,
      ),
    ).toBe('');
    expect(
      inlineText(
        <ModelQuotaZone
          quota={{
            fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 0.1 },
          }}
        />,
      ),
    ).toBe('· 5h 99%');

    expect(
      inlineText(
        <ModelQuotaZone
          quota={{
            fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 76 },
          }}
        />,
      ),
    ).toBe('· 5h 24% remaining');

    expect(
      inlineText(
        <ModelQuotaZone
          quota={{
            fiveHour: { id: 'five_hour', name: '5-hour', usedPercent: 75 },
          }}
        />,
      ),
    ).toBe('· 5h 25%');
  });
});
