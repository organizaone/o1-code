/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import type { GenerateContentResponseUsageMetadata } from '@google/genai';
import {
  addAiCredits,
  formatAiCredits,
  isCopilotGatewayModel,
  readAiCreditsNano,
  sessionUsageForModel,
} from './ai-credits.js';
import { setGenAiUsageProvenance } from './gen-ai-usage.js';
import { ApiResponseEvent } from './types.js';
import { UiTelemetryService } from './uiTelemetry.js';
import { EVENT_API_RESPONSE } from './constants.js';

function responseEvent(model: string, credits?: number) {
  const usage: GenerateContentResponseUsageMetadata = {
    promptTokenCount: 10,
    candidatesTokenCount: 2,
    totalTokenCount: 12,
  };
  setGenAiUsageProvenance(
    usage,
    credits === undefined ? {} : { aiCreditsNano: credits },
  );
  return new ApiResponseEvent('r', model, 100, 'p', 'openai', usage);
}

function uiEvent(event: ApiResponseEvent) {
  return {
    ...event,
    'event.name': EVENT_API_RESPONSE,
  } as unknown as Parameters<UiTelemetryService['addEvent']>[0];
}

describe('AI Credits', () => {
  it('reads only a whole, non-negative amount from a usage object', () => {
    expect(readAiCreditsNano({ o1gw_ai_credits_nano: 420 })).toBe(420);
    for (const value of [
      undefined,
      -1,
      1.5,
      '420',
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(
        readAiCreditsNano({ o1gw_ai_credits_nano: value }),
      ).toBeUndefined();
    }
    expect(readAiCreditsNano(undefined)).toBeUndefined();
  });

  it('recognizes the gateway Copilot model ids', () => {
    expect(isCopilotGatewayModel('copilot/gpt-5')).toBe(true);
    expect(isCopilotGatewayModel('own-copilot/gpt-5')).toBe(true);
    expect(isCopilotGatewayModel('o1gw/own/copilot/abc/gpt-5')).toBe(true);
    expect(isCopilotGatewayModel('claude-opus-5-5')).toBe(false);
    expect(isCopilotGatewayModel('copilotish/model')).toBe(false);
    expect(isCopilotGatewayModel(undefined)).toBe(false);
  });

  it('sums reported amounts and marks the total partial on a Copilot response without one', () => {
    let state = addAiCredits(undefined, 400_000_000, true, 100);
    state = addAiCredits(state, 20_000_000, true, 50);
    expect(state).toEqual({
      nano: 420_000_000,
      reported: true,
      partial: false,
      tokens: 150,
    });
    expect(addAiCredits(state, undefined, false, 70)).toBe(state);
    expect(addAiCredits(state, undefined, true, 30)).toEqual({
      nano: 420_000_000,
      reported: true,
      partial: true,
      tokens: 180,
    });
    expect(addAiCredits(undefined, undefined, true)).toEqual({
      nano: 0,
      reported: false,
      partial: true,
      tokens: 0,
    });
    expect(
      addAiCredits(
        {
          nano: Number.MAX_SAFE_INTEGER,
          reported: true,
          partial: false,
          tokens: 0,
        },
        1,
        true,
        5,
      ),
    ).toEqual({
      nano: Number.MAX_SAFE_INTEGER,
      reported: true,
      partial: true,
      tokens: 5,
    });
  });

  it('formats credits for the footer with three decimals in the locale', () => {
    expect(formatAiCredits(0, 'en')).toBe('0.000');
    expect(formatAiCredits(5, 'en')).toBe('0.000');
    expect(formatAiCredits(499_999, 'en')).toBe('0.000');
    expect(formatAiCredits(639_000, 'en')).toBe('0.001');
    expect(formatAiCredits(420_000_000, 'en')).toBe('0.420');
    expect(formatAiCredits(22_697_535_000, 'en')).toBe('22.698');
    expect(formatAiCredits(1_500_400_000_000, 'en')).toBe('1500.400');
    expect(formatAiCredits(5, 'pt')).toBe('0,000');
    expect(formatAiCredits(22_697_535_000, 'pt')).toBe('22,698');
    expect(formatAiCredits(1_500_400_000_000, 'pt')).toBe('1500,400');
  });

  it('does not mark the total partial for a Copilot response without credits or tokens', () => {
    const service = new UiTelemetryService();
    service.addEvent(
      uiEvent(responseEvent('copilot/gpt-5', 400_000_000)),
      's3',
    );
    const handover = responseEvent('copilot/gpt-5');
    handover.input_token_count = 0;
    handover.output_token_count = 0;
    handover.total_token_count = 0;
    service.addEvent(uiEvent(handover), 's3');
    service.addEvent(uiEvent(responseEvent('copilot/gpt-5', 0)), 's3');
    expect(service.getMetricsForSession('s3').aiCredits).toEqual({
      nano: 400_000_000,
      reported: true,
      partial: false,
      tokens: 24,
    });
  });

  it('flows from the usage provenance through the API response event into the session metrics', () => {
    const service = new UiTelemetryService();
    const first = responseEvent('copilot/gpt-5', 400_000_000);
    expect(first.ai_credits_nano).toBe(400_000_000);
    service.addEvent(uiEvent(first), 's1');
    service.addEvent(uiEvent(responseEvent('copilot/gpt-5', 20_000_000)), 's1');
    service.addEvent(uiEvent(responseEvent('claude-opus-5-5')), 's1');
    expect(service.getMetricsForSession('s1').aiCredits).toEqual({
      nano: 420_000_000,
      reported: true,
      partial: false,
      tokens: 24,
    });
    service.addEvent(uiEvent(responseEvent('own-copilot/gpt-5')), 's1');
    expect(service.getMetricsForSession('s1').aiCredits?.partial).toBe(true);
    expect(service.getMetricsForSession('s1').aiCredits?.tokens).toBe(36);
    expect(
      service.getMetricsForSession('s1').models['copilot/gpt-5'].tokens.total,
    ).toBe(24);
  });

  it('shows the usage in the unit of the current model', () => {
    const credits = {
      nano: 420_000_000,
      reported: true,
      partial: false,
      tokens: 1_000,
    };
    expect(sessionUsageForModel(1_320, credits, 'copilot/gpt-5')).toEqual({
      unit: 'aiCredits',
      nano: 420_000_000,
    });
    expect(sessionUsageForModel(1_320, credits, 'own-copilot/gpt-5')).toEqual({
      unit: 'aiCredits',
      nano: 420_000_000,
    });
    // Switching away from Copilot counts tokens again, without the Copilot ones.
    expect(sessionUsageForModel(1_320, credits, 'claude-opus-5-5')).toEqual({
      unit: 'tokens',
      tokens: 320,
    });
    expect(sessionUsageForModel(1_320, credits, undefined)).toEqual({
      unit: 'tokens',
      tokens: 320,
    });
  });

  it('counts every token while no credits were reported', () => {
    const unreported = {
      nano: 0,
      reported: false,
      partial: true,
      tokens: 1_000,
    };
    expect(sessionUsageForModel(1_300, unreported, 'copilot/gpt-5')).toEqual({
      unit: 'tokens',
      tokens: 1_300,
    });
    expect(sessionUsageForModel(1_300, undefined, 'claude-opus-5-5')).toEqual({
      unit: 'tokens',
      tokens: 1_300,
    });
  });

  it('leaves out the tokens of credit-billed responses whatever model id they carry', () => {
    const service = new UiTelemetryService();
    // The gateway may answer with the model it picked, not the Copilot id.
    const picked = responseEvent('gpt-5.1', 400_000_000);
    service.addEvent(uiEvent(picked), 's4');
    service.addEvent(uiEvent(responseEvent('claude-opus-5-5')), 's4');
    const metrics = service.getMetricsForSession('s4');
    const total = Object.values(metrics.models).reduce(
      (sum, model) => sum + model.tokens.total,
      0,
    );
    expect(
      sessionUsageForModel(total, metrics.aiCredits, 'claude-opus-5-5'),
    ).toEqual({ unit: 'tokens', tokens: 12 });
  });

  it('leaves a session without Copilot credits untouched', () => {
    const service = new UiTelemetryService();
    service.addEvent(uiEvent(responseEvent('claude-opus-5-5')), 's2');
    expect(service.getMetricsForSession('s2').aiCredits).toBeUndefined();
    expect(responseEvent('claude-opus-5-5').ai_credits_nano).toBeUndefined();
  });
});
