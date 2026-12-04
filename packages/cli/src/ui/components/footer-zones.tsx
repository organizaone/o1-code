/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type React from 'react';
import { Text } from 'ink';
import { ApprovalMode } from '@organizaone/o1-code-core/config/approval-mode.js';
import { formatAiCredits } from '@organizaone/o1-code-core/telemetry/ai-credits.js';
import { extendedTheme, theme } from '../semantic-colors.js';
import { glyphs } from '../glyphs.js';
import { getCurrentLanguage, t } from '../../i18n/index.js';
import { atLeast, type LayoutTier } from '../utils/layout-tier.js';
import type { WorkingTreeDiff } from '../hooks/use-working-tree-diff.js';
import { useSecondsSince } from '../hooks/use-turn-clock.js';
import {
  isWeeklyQuotaLow,
  type ModelQuotaFooterState,
  type ModelQuotaWindow,
} from '../hooks/use-model-quota-footer.js';

const SEP = ' · ';
const CONTEXT_BAR_CELLS = 6;

export function formatTurnTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

const TOKEN_SCALES = [
  { size: 1e9, template: '{{value}}B' },
  { size: 1e6, template: '{{value}}M' },
  { size: 1e3, template: '{{value}}K' },
] as const;

/**
 * A token count short enough for the footer: whole below a thousand, then two
 * decimals with the locale's own separator and its suffix for thousand,
 * million or billion (`422,58 Mi` in Portuguese, `422.58M` in English).
 */
export function formatTokens(tokens: number): string {
  const count = Math.max(0, Math.round(tokens));
  if (count < 1000) return String(count);
  const language = getCurrentLanguage();
  // The largest scale the rounded value reaches, so 999,995 reads 1.00M and
  // never 1000.00K.
  const chosen =
    TOKEN_SCALES.find((s) => Math.round((count / s.size) * 100) >= 100) ??
    TOKEN_SCALES[2];
  let value: string;
  try {
    value = new Intl.NumberFormat(language, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      useGrouping: false,
    }).format(count / chosen.size);
  } catch {
    value = (count / chosen.size).toFixed(2);
  }
  return t(chosen.template, { value });
}

export function modeLabel(mode: ApprovalMode): string {
  switch (mode) {
    case ApprovalMode.PLAN:
      return t('PLAN');
    case ApprovalMode.AUTO_EDIT:
      return t('EDITS');
    case ApprovalMode.AUTO:
      return t('AUTO');
    case ApprovalMode.YOLO:
      return t('YOLO');
    default:
      return t('DEFAULT');
  }
}

function modeColor(mode: ApprovalMode): string {
  switch (mode) {
    case ApprovalMode.AUTO_EDIT:
      return theme.status.warning;
    case ApprovalMode.YOLO:
      return theme.status.error;
    case ApprovalMode.PLAN:
      return theme.status.success;
    default:
      return extendedTheme.ui.brandSoft;
  }
}

const Sep = () => <Text color={extendedTheme.ui.separator}>{SEP}</Text>;

/** A model that takes an effort, running on the one its provider picks. */
export const REASONING_DEFAULT = 'default';

export const ModeZone: React.FC<{
  tier: LayoutTier;
  mode: ApprovalMode;
  model: string;
  reasoning?: string | false;
  safeMode?: boolean;
  debugMode?: boolean;
  /** The Summary display mode is set; Detailed adds nothing. */
  summaryMode?: boolean;
}> = ({ tier, mode, model, reasoning, safeMode, debugMode, summaryMode }) => {
  const reasoningText =
    reasoning === undefined || !atLeast(tier, 'compact')
      ? ''
      : reasoning === false
        ? t('off')
        : reasoning === REASONING_DEFAULT
          ? t('DEFAULT').toLocaleLowerCase()
          : t(reasoning);
  return (
    <Text color={extendedTheme.text.muted} wrap="truncate">
      <Text color={modeColor(mode)} bold>
        {`${glyphs().dot} ${modeLabel(mode)}`}
      </Text>
      <Text color={extendedTheme.ui.separator}>{' │ '}</Text>
      <Text color={theme.text.primary}>{model}</Text>
      {reasoningText && (
        <>
          <Sep />
          {reasoningText}
        </>
      )}
      {summaryMode && atLeast(tier, 'compact') && (
        <>
          <Sep />
          <Text color={extendedTheme.ui.brandSoft}>{t('summary')}</Text>
        </>
      )}
      {safeMode && (
        <>
          <Sep />
          <Text color={theme.status.warning}>Safe Mode</Text>
        </>
      )}
      {debugMode && (
        <>
          <Sep />
          <Text color={theme.status.warning}>Debug Mode</Text>
        </>
      )}
    </Text>
  );
};

export const GitZone: React.FC<{
  branch?: string;
  diff: WorkingTreeDiff | null;
}> = ({ branch, diff }) =>
  branch ? (
    <Text wrap="truncate">
      <Text
        color={theme.text.accent}
      >{`${glyphs().branchPrefix}${branch}`}</Text>
      {diff && (diff.linesAdded > 0 || diff.linesRemoved > 0) && (
        <>
          {' '}
          <Text color={theme.status.success}>{`+${diff.linesAdded}`}</Text>{' '}
          <Text color={theme.status.error}>{`-${diff.linesRemoved}`}</Text>
        </>
      )}
    </Text>
  ) : null;

/** The turn time; ticks on its own so the rest of the app does not redraw. */
const TurnTime: React.FC<{ startedAt?: number }> = ({ startedAt }) => {
  const seconds = useSecondsSince(startedAt);
  return <>{seconds === undefined ? '—' : formatTurnTime(seconds)}</>;
};

export const UsageZone: React.FC<{
  tier: LayoutTier;
  contextPercent: number;
  /**
   * The session's tokens as the provider reported them (every prompt, cache
   * included, plus every output); undefined before the first report.
   */
  tokens?: number;
  turnStartedAt?: number;
  status: 'checking' | 'online' | 'failed' | 'standby' | 'none';
  modelQuota?: ModelQuotaFooterState;
  /**
   * The session's GitHub Copilot AI Credits, when the gateway reported any:
   * shown in place of the tokens, `≥` when the total misses a response.
   */
  aiCredits?: { nano: number; partial: boolean };
}> = ({
  tier,
  contextPercent,
  tokens,
  turnStartedAt,
  status,
  modelQuota,
  aiCredits,
}) => {
  const wide = atLeast(tier, 'compact');
  const percent = Math.min(100, Math.max(0, contextPercent));
  const full = Math.round((percent / 100) * CONTEXT_BAR_CELLS);
  const statusNode =
    status === 'failed' ? (
      <Text color={theme.status.error}>
        {`${glyphs().dot}${wide ? ` ${t('failed')}` : ''}`}
      </Text>
    ) : status === 'checking' ? (
      <Text color={extendedTheme.text.muted}>
        {`${glyphs().hollow}${wide ? ` ${t('checking')}` : ''}`}
      </Text>
    ) : status === 'standby' ? (
      <Text color={extendedTheme.text.muted}>
        {`${glyphs().hollow}${wide ? ` ${t('standby')}` : ''}`}
      </Text>
    ) : status === 'none' ? (
      <Text color={extendedTheme.text.muted}>
        {`${glyphs().hollow}${wide ? ` ${t('no provider')}` : ''}`}
      </Text>
    ) : (
      <Text color={theme.status.success}>
        {`${glyphs().dot}${wide ? ` ${t('online')}` : ''}`}
      </Text>
    );
  return (
    <Text color={extendedTheme.text.muted}>
      {atLeast(tier, 'full') && (
        <>
          <Text color={extendedTheme.ui.brand}>
            {glyphs().barFull.repeat(full)}
          </Text>
          <Text color={extendedTheme.ui.separator}>
            {glyphs().barEmpty.repeat(CONTEXT_BAR_CELLS - full)}
          </Text>{' '}
        </>
      )}
      {`${Math.round(contextPercent)}% ctx`}
      <ModelQuotaZone quota={modelQuota} />
      {wide && (
        <>
          <Sep />
          {aiCredits ? (
            <>
              <Text color={theme.text.primary}>
                {`${aiCredits.partial ? '≥' : ''}${formatAiCredits(aiCredits.nano, getCurrentLanguage())}`}
              </Text>
              {' AIC'}
            </>
          ) : tokens === undefined ? (
            '— tok'
          ) : (
            <>
              <Text color={theme.text.primary}>{formatTokens(tokens)}</Text>
              {' tok'}
            </>
          )}
        </>
      )}
      <Sep />
      <TurnTime startedAt={turnStartedAt} />
      <Sep />
      {statusNode}
    </Text>
  );
};

function quotaLabel(window: ModelQuotaWindow, fallback: string): string {
  return window.id === 'five_hour' ? fallback : window.name;
}

function quotaText(
  window: ModelQuotaWindow,
  fallback: string,
): string | undefined {
  if (typeof window.usedPercent !== 'number') return undefined;
  const remaining = Math.min(100, Math.max(0, 100 - window.usedPercent));
  const percent = String(Math.floor(remaining));
  const remainingLabel = remaining < 25 ? ` ${t('remaining')}` : '';
  return `${quotaLabel(window, fallback)} ${percent}%${remainingLabel}`;
}

/** Selected-model quota shown next to the built-in context indicator. */
export const ModelQuotaZone: React.FC<{
  quota: ModelQuotaFooterState | undefined;
}> = ({ quota }) => {
  const fiveHour = quota?.fiveHour;
  const weekly = quota?.weekly;
  const lowWeekly = weekly && isWeeklyQuotaLow(weekly) ? weekly : undefined;
  const fiveHourText = fiveHour ? quotaText(fiveHour, '5h') : undefined;
  const weeklyText = lowWeekly ? quotaText(lowWeekly, 'week') : undefined;
  if (!fiveHourText && !weeklyText) return null;
  return (
    <>
      {fiveHourText && (
        <>
          <Sep />
          <Text color={extendedTheme.ui.brandSoft}>{fiveHourText}</Text>
        </>
      )}
      {weeklyText && (
        <>
          <Sep />
          <Text color={theme.status.warning}>{`! ${weeklyText}`}</Text>
        </>
      )}
    </>
  );
};
