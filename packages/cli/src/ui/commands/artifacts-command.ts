/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { openBrowserSecurely } from '@organizaone/o1-code-core/utils/secure-browser-launcher.js';
import {
  listGatewayArtifacts,
  resolveGatewayEndpoint,
  type GatewayArtifactListing,
} from '@organizaone/o1-code-core/tools/artifact/gateway-client.js';
import {
  CommandKind,
  type CommandContext,
  type SlashCommand,
} from './types.js';
import { MessageType } from '../types.js';
import { t } from '../../i18n/index.js';
import { copyToClipboard } from '../utils/commandUtils.js';

export interface ArtifactsCommandDeps {
  list: typeof listGatewayArtifacts;
  open: (url: string) => Promise<void>;
  copy: (text: string) => Promise<void>;
}

const defaultDeps: ArtifactsCommandDeps = {
  list: listGatewayArtifacts,
  open: (url) => openBrowserSecurely(url),
  copy: copyToClipboard,
};

/** The current session's artifacts first, then the rest, each most recent first. */
export function orderArtifacts(
  artifacts: GatewayArtifactListing[],
  sessionId: string,
): GatewayArtifactListing[] {
  return [
    ...artifacts.filter((entry) => entry.sessionId === sessionId),
    ...artifacts.filter((entry) => entry.sessionId !== sessionId),
  ];
}

function day(iso: string | undefined): string | undefined {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined;
}

function formatList(
  artifacts: GatewayArtifactListing[],
  sessionId: string,
): string {
  const lines = artifacts.map((entry, index) => {
    const marks = [
      entry.sessionId === sessionId ? t('this session') : undefined,
      day(entry.expiresAt)
        ? t('expires {{date}}', { date: day(entry.expiresAt)! })
        : undefined,
    ].filter(Boolean);
    return `${index + 1}. ${entry.title}${marks.length ? ` (${marks.join(', ')})` : ''}\n   ${entry.url}`;
  });
  return [
    t('Artifacts in your gateway account:'),
    ...lines,
    t(
      'Use /artifacts open <n> to open one, or /artifacts copy <n> to copy its link.',
    ),
  ].join('\n');
}

export function createArtifactsCommand(
  deps: ArtifactsCommandDeps = defaultDeps,
): SlashCommand {
  return {
    name: 'artifacts',
    get description() {
      return t(
        'List the artifacts in your gateway account, open one or copy its link',
      );
    },
    argumentHint: '[open <n> | copy <n>]',
    kind: CommandKind.BUILT_IN,
    supportedModes: ['interactive', 'non_interactive', 'acp'] as const,
    action: async (context: CommandContext, args: string) => {
      const config = context.services.config;
      const endpoint = config
        ? resolveGatewayEndpoint(config.getContentGeneratorConfig())
        : undefined;
      if (!config || !endpoint) {
        return {
          type: 'message' as const,
          messageType: 'info' as const,
          content: t(
            'Artifacts are kept in your account only when the session is connected to an o1-gateway.',
          ),
        };
      }
      const [verb, position] = args.trim().split(/\s+/);
      if (verb && verb !== 'open' && verb !== 'copy') {
        return {
          type: 'message' as const,
          messageType: 'error' as const,
          content: t('Usage: /artifacts [open <n> | copy <n>]'),
        };
      }
      let artifacts: GatewayArtifactListing[];
      try {
        const clientVersion = config.getCliVersion();
        artifacts = orderArtifacts(
          await deps.list(endpoint, clientVersion ? { clientVersion } : {}),
          config.getSessionId(),
        );
      } catch (error) {
        return {
          type: 'message' as const,
          messageType: 'error' as const,
          content: t('Could not list the artifacts: {{error}}', {
            error: error instanceof Error ? error.message : String(error),
          }),
        };
      }
      if (!verb) {
        return {
          type: 'message' as const,
          messageType: 'info' as const,
          content: artifacts.length
            ? formatList(artifacts, config.getSessionId())
            : t('There are no artifacts in your gateway account.'),
        };
      }
      const index = Number(position);
      const target =
        Number.isInteger(index) && index >= 1
          ? artifacts[index - 1]
          : undefined;
      if (!target) {
        return {
          type: 'message' as const,
          messageType: 'error' as const,
          content: t('No artifact number {{n}}; /artifacts lists them.', {
            n: position ?? '',
          }),
        };
      }
      if (verb === 'copy') {
        try {
          await deps.copy(target.url);
        } catch {
          return {
            type: 'message' as const,
            messageType: 'info' as const,
            content: t('Could not copy the link. It is: {{url}}', {
              url: target.url,
            }),
          };
        }
        return {
          type: 'message' as const,
          messageType: 'info' as const,
          content: t('Link copied: {{url}}', { url: target.url }),
        };
      }
      if (context.executionMode !== 'interactive') {
        return {
          type: 'message' as const,
          messageType: 'info' as const,
          content: target.url,
        };
      }
      try {
        await deps.open(target.url);
      } catch {
        context.ui.addItem(
          {
            type: MessageType.ERROR,
            text: t('Failed to open browser. The artifact is at {{url}}', {
              url: target.url,
            }),
          },
          Date.now(),
        );
        return;
      }
      return {
        type: 'message' as const,
        messageType: 'info' as const,
        content: t('Opening {{title}} in your browser: {{url}}', {
          title: target.title,
          url: target.url,
        }),
      };
    },
  };
}

export const artifactsCommand = createArtifactsCommand();
