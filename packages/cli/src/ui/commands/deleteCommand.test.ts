/**
 * @license
 * Copyright 2025 O1-Code
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Config } from '@organizaone/o1-code-core';
import { deleteCommand } from './deleteCommand.js';
import { type CommandContext, type SlashCommand } from './types.js';
import { createMockCommandContext } from '../../test-utils/mockCommandContext.js';

describe('deleteCommand', () => {
  let mockContext: CommandContext;

  beforeEach(() => {
    mockContext = createMockCommandContext();
  });

  it('should have the correct name and description', () => {
    expect(deleteCommand.name).toBe('delete');
    expect(deleteCommand.description).toBe('Delete a previous session');
  });

  it('should return a dialog action to open the delete dialog', async () => {
    const result = await deleteCommand.action!(mockContext, '');

    expect(result).toEqual({
      type: 'dialog',
      dialog: 'delete',
    });
  });

  describe('empty', () => {
    const emptyCommand = deleteCommand.subCommands?.find(
      (command) => command.name === 'empty',
    ) as SlashCommand;
    const listEmptySessionIds =
      vi.fn<
        (options: {
          excludeSessionIds?: readonly string[];
        }) => Promise<string[]>
      >();
    const config = {
      getSessionId: () => 'current',
      getSessionService: () => ({ listEmptySessionIds }),
    } as unknown as Config;

    const run = (overwriteConfirmed = false) =>
      emptyCommand.action!(
        createMockCommandContext({
          services: { config },
          invocation: { raw: '/delete empty', name: 'empty', args: '' },
          overwriteConfirmed,
        }),
        '',
      );

    beforeEach(() => {
      listEmptySessionIds.mockReset();
    });

    it('is an interactive subcommand', () => {
      expect(emptyCommand.supportedModes).toEqual(['interactive']);
      expect(emptyCommand.description).toBe(
        'Delete every session without content',
      );
    });

    it('never counts the current session', async () => {
      listEmptySessionIds.mockResolvedValue([]);

      await run();

      expect(listEmptySessionIds).toHaveBeenCalledWith({
        excludeSessionIds: ['current'],
      });
    });

    it('says so when there is nothing to delete', async () => {
      listEmptySessionIds.mockResolvedValue([]);

      expect(await run()).toEqual({
        type: 'message',
        messageType: 'info',
        content: 'No empty sessions to delete.',
      });
    });

    it('asks first, giving the count, with No as the default', async () => {
      listEmptySessionIds.mockResolvedValue(['a', 'b']);

      expect(await run()).toEqual({
        type: 'confirm_action',
        prompt:
          'Delete 2 empty session(s)? They only ran local commands. This cannot be undone.',
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        defaultDeny: true,
        originalInvocation: { raw: '/delete empty' },
      });
    });

    it('hands the sessions to the batch delete once confirmed', async () => {
      listEmptySessionIds.mockResolvedValue(['a', 'b']);

      expect(await run(true)).toEqual({
        type: 'dialog',
        dialog: 'delete',
        sessionIds: ['a', 'b'],
      });
    });
  });
});
