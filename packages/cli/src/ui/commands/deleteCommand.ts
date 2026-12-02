/**
 * @license
 * Copyright 2025 O1-Code
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SlashCommand, SlashCommandActionReturn } from './types.js';
import { CommandKind } from './types.js';
import { t } from '../../i18n/index.js';

/**
 * Deletes, at once, the sessions the pickers no longer show: those that only
 * ran local slash commands. The current session is never one of them. The
 * deletion itself goes through the same batch path as the picker's
 * multi-selection, after a confirmation that gives the count.
 */
const deleteEmptyCommand: SlashCommand = {
  name: 'empty',
  kind: CommandKind.BUILT_IN,
  supportedModes: ['interactive'],
  get description() {
    return t('Delete every session without content');
  },
  action: async (context): Promise<SlashCommandActionReturn> => {
    const { config } = context.services;
    if (!config) {
      return {
        type: 'message',
        messageType: 'error',
        content: t('Configuration not available.'),
      };
    }

    const sessionIds = await config
      .getSessionService()
      .listEmptySessionIds({ excludeSessionIds: [config.getSessionId()] });
    if (sessionIds.length === 0) {
      return {
        type: 'message',
        messageType: 'info',
        content: t('No empty sessions to delete.'),
      };
    }

    if (!context.overwriteConfirmed) {
      return {
        type: 'confirm_action',
        prompt: t(
          'Delete {{count}} empty session(s)? They only ran local commands. This cannot be undone.',
          { count: String(sessionIds.length) },
        ),
        confirmLabel: t('Delete'),
        cancelLabel: t('Cancel'),
        defaultDeny: true,
        originalInvocation: {
          raw: context.invocation?.raw || '/delete empty',
        },
      };
    }

    return { type: 'dialog', dialog: 'delete', sessionIds };
  },
};

export const deleteCommand: SlashCommand = {
  name: 'delete',
  kind: CommandKind.BUILT_IN,
  get description() {
    return t('Delete a previous session');
  },
  action: async (): Promise<SlashCommandActionReturn> => ({
    type: 'dialog',
    dialog: 'delete',
  }),
  subCommands: [deleteEmptyCommand],
};
