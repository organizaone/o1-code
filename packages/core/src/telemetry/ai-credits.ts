/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * The `usage` field in which the OrganizaOne gateway reports the AI Credits a
 * GitHub Copilot response used, in nano-AIU (1 AI Credit = 1e9), on the
 * Anthropic, Chat Completions and Responses protocols alike. The gateway
 * omits it when any model call of the response did not report its amount.
 */
export const AI_CREDITS_USAGE_FIELD = 'o1gw_ai_credits_nano';

export const NANO_AIU_PER_CREDIT = 1_000_000_000;

/** A provider `usage` object's AI Credits, when it carries a valid amount. */
export function readAiCreditsNano(usage: unknown): number | undefined {
  if (!usage || typeof usage !== 'object') return undefined;
  const value = (usage as Record<string, unknown>)[AI_CREDITS_USAGE_FIELD];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

/**
 * Whether a model id is served by GitHub Copilot through the gateway:
 * `copilot/…`, `own-copilot/…` or `o1gw/own/copilot/…`. A response from one
 * of these without AI Credits leaves the session's credit total partial.
 */
export function isCopilotGatewayModel(model: string | undefined): boolean {
  return typeof model === 'string' && /(?:^|\/|own-)copilot\//.test(model);
}

/** The session's AI Credits, summed from every response that reported them. */
export interface AiCreditsMetrics {
  /** Sum of the reported amounts, in nano-AIU. */
  nano: number;
  /** At least one response reported an amount. */
  reported: boolean;
  /**
   * The total misses something: a Copilot response came without an amount,
   * or the sum left the exact integer range.
   */
  partial: boolean;
  /**
   * Tokens of the responses billed in credits. Counted per response rather
   * than per model id, since a response may name the model the gateway picked
   * instead of the Copilot id it was asked for.
   */
  tokens: number;
}

/** The session's usage in the unit the current model is billed in. */
export type SessionUsage =
  | { unit: 'aiCredits'; nano: number }
  | { unit: 'tokens'; tokens: number };

/**
 * The session's usage to show for the current model. A GitHub Copilot model
 * shows the session's AI Credits once the gateway reported any; any other
 * model shows the tokens not billed in credits, so switching away from
 * Copilot moves the count to tokens instead of freezing on the credits.
 */
export function sessionUsageForModel(
  sessionTokens: number,
  credits: AiCreditsMetrics | undefined,
  model: string | undefined,
): SessionUsage {
  if (!credits?.reported) return { unit: 'tokens', tokens: sessionTokens };
  if (isCopilotGatewayModel(model)) {
    return { unit: 'aiCredits', nano: credits.nano };
  }
  return {
    unit: 'tokens',
    tokens: Math.max(0, sessionTokens - credits.tokens),
  };
}

/**
 * Adds one response to the session's AI Credits; returns the new state.
 * `tokens` is the response's total, counted when it is billed in credits.
 */
export function addAiCredits(
  current: AiCreditsMetrics | undefined,
  amount: number | undefined,
  copilot: boolean,
  tokens = 0,
): AiCreditsMetrics | undefined {
  if (amount === undefined) {
    if (!copilot) return current;
    const base = current ?? { nano: 0, reported: false, tokens: 0 };
    return { ...base, partial: true, tokens: base.tokens + tokens };
  }
  const base = current ?? {
    nano: 0,
    reported: false,
    partial: false,
    tokens: 0,
  };
  const sum = base.nano + amount;
  return Number.isSafeInteger(sum)
    ? {
        nano: sum,
        reported: true,
        partial: base.partial,
        tokens: base.tokens + tokens,
      }
    : {
        nano: base.nano,
        reported: true,
        partial: true,
        tokens: base.tokens + tokens,
      };
}

/**
 * Credits for the footer's `AIC` unit: always three decimals, so the number
 * keeps its width as it grows, with the locale's decimal separator and no
 * grouping (the footer is compact).
 */
export function formatAiCredits(nano: number, locale?: string): string {
  const credits = nano / NANO_AIU_PER_CREDIT;
  const format = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
    useGrouping: false,
  });
  return format.format(credits);
}
