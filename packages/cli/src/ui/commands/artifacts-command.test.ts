/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it, vi } from 'vitest';
import type { GatewayArtifactListing } from '@organizaone/o1-code-core/tools/artifact/gateway-client.js';
import { createMockCommandContext } from '../../test-utils/mockCommandContext.js';
import type { Config } from '@organizaone/o1-code-core';
import { createArtifactsCommand, orderArtifacts } from './artifacts-command.js';

const entry = (
  id: string,
  sessionId: string,
  title = id,
): GatewayArtifactListing => ({
  id,
  clientId: `c-${id}`,
  title,
  url: `https://chat.organizaone.com/a/${id}`,
  sessionId,
  expiresAt: '2027-01-09T14:00:00.000Z',
});

const listing = [
  entry('a1', 'other', 'Older plan'),
  entry('a2', 'current', 'This report'),
  entry('a3', 'other', 'Dashboard'),
];

function context(
  generator: Record<string, unknown>,
  executionMode: 'interactive' | 'non_interactive' = 'interactive',
) {
  const config = {
    getContentGeneratorConfig: () => generator,
    getCliVersion: () => '1.0.0',
    getSessionId: () => 'current',
  } as unknown as Config;
  return createMockCommandContext({
    services: { config },
    executionMode,
  });
}

const gateway = { baseUrl: 'https://api.organizaone.com/v1', apiKey: 'k' };

describe('/artifacts', () => {
  it('puts the current session first', () => {
    expect(orderArtifacts(listing, 'current').map((e) => e.id)).toEqual([
      'a2',
      'a1',
      'a3',
    ]);
  });

  it('lists the account’s artifacts with their links', async () => {
    const list = vi.fn(async () => listing);
    const command = createArtifactsCommand({
      list,
      open: vi.fn(),
      copy: vi.fn(),
    });
    const result = await command.action!(context(gateway), '');
    expect(list).toHaveBeenCalledWith(
      { baseUrl: gateway.baseUrl, apiKey: 'k' },
      { clientVersion: '1.0.0' },
    );
    const content = (result as { content: string }).content;
    expect(content).toMatch(
      /1\. This report \(this session, expires 2027-01-09\)\n {3}https:\/\/chat\.organizaone\.com\/a\/a2/,
    );
    expect(content).toMatch(/2\. Older plan/);
  });

  it('opens and copies by the listed number', async () => {
    const open = vi.fn(async () => undefined);
    const copy = vi.fn(async () => undefined);
    const command = createArtifactsCommand({
      list: async () => listing,
      open,
      copy,
    });
    await command.action!(context(gateway), 'open 1');
    expect(open).toHaveBeenCalledWith('https://chat.organizaone.com/a/a2');
    await command.action!(context(gateway), 'copy 3');
    expect(copy).toHaveBeenCalledWith('https://chat.organizaone.com/a/a3');
    const missing = await command.action!(context(gateway), 'open 9');
    expect((missing as { messageType: string }).messageType).toBe('error');
  });

  it('explains that artifacts need a gateway', async () => {
    const list = vi.fn();
    const command = createArtifactsCommand({
      list,
      open: vi.fn(),
      copy: vi.fn(),
    });
    const result = await command.action!(
      context({ baseUrl: 'https://api.example.com', apiKey: 'k' }),
      '',
    );
    expect(list).not.toHaveBeenCalled();
    expect((result as { content: string }).content).toMatch(/o1-gateway/);
  });

  it('reports a listing failure in one line', async () => {
    const command = createArtifactsCommand({
      list: async () => {
        throw new Error('the gateway could not be reached');
      },
      open: vi.fn(),
      copy: vi.fn(),
    });
    const result = await command.action!(context(gateway), '');
    expect((result as { content: string }).content).toBe(
      'Could not list the artifacts: the gateway could not be reached',
    );
  });
});
