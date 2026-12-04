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
}

/** Adds one response to the session's AI Credits; returns the new state. */
export function addAiCredits(
  current: AiCreditsMetrics | undefined,
  amount: number | undefined,
  copilot: boolean,
): AiCreditsMetrics | undefined {
  if (amount === undefined) {
    if (!copilot) return current;
    return { nano: 0, reported: false, ...current, partial: true };
  }
  const base = current ?? { nano: 0, reported: false, partial: false };
  const sum = base.nano + amount;
  return Number.isSafeInteger(sum)
    ? { nano: sum, reported: true, partial: base.partial }
    : { nano: base.nano, reported: true, partial: true };
}

/**
 * Credits for the footer: two decimals from one credit up, two significant
 * digits below it (a call can cost a small fraction of a credit) down to
 * 0.0001, none from a hundred up.
 */
export function formatAiCredits(nano: number): string {
  const credits = nano / NANO_AIU_PER_CREDIT;
  if (credits === 0) return '0';
  if (credits >= 100) return credits.toFixed(0);
  if (credits >= 1) return credits.toFixed(2);
  if (credits < 0.0001) return '<0.0001';
  return String(Number(credits.toPrecision(2)));
}
