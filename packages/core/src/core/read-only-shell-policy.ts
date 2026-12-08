/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { Config } from '../config/config.js';
import { ToolNames } from '../tools/tool-names.js';
import {
  classifyShellCommandSafetyInDirectory,
  type ShellCommandSafety,
} from '../utils/shellAstParser.js';
import { normalizeMonitorCommand } from '../utils/shell-utils.js';
import type { SubagentConfig } from '../subagents/types.js';

/**
 * Why a read-only agent's shell call was refused. An agent such as Explore
 * runs with no person to approve a command, so a command that cannot be shown
 * to be read-only is refused like one that writes.
 */
export function readOnlyShellBlockMessage(
  classification: Exclude<ShellCommandSafety, 'read-only'>,
): string {
  const reason =
    classification === 'write'
      ? 'it writes files or changes system state (output redirection counts, except to /dev/null)'
      : 'it could not be shown to be read-only (find -exec and unusual syntax cannot be checked)';
  return `This agent is read-only, so the shell command was not run: ${reason}. Use read-only commands (ls, cat, grep, find, git log, git diff) or the search tools, and leave any change to the caller in your report.`;
}

/**
 * Drops redirections to /dev/null, which discard output rather than write
 * it: `grep -rn x src 2>/dev/null` is how a search silences unreadable
 * files, and the classifier would otherwise count it as a write.
 */
export function withoutDevNullRedirects(command: string): string {
  return command.replace(
    /(^|[\s;|&(])(?:\d+|&)?>>?\s*\/dev\/null(?=$|[\s;|&)])/g,
    '$1',
  );
}

/**
 * Checks a shell or monitor call made under a `read-only` shell policy (see
 * `Config.getShellPolicy`). Returns the message to refuse the call with, or
 * undefined when the call may go on to the normal permission flow.
 */
export async function evaluateReadOnlyShellPolicy(input: {
  config: Pick<Config, 'getTargetDir'> &
    Partial<Pick<Config, 'getShellPolicy'>>;
  toolName: string;
  params: Record<string, unknown>;
}): Promise<string | undefined> {
  // Optional: schedulers also run on hand-built configs that predate it.
  if (input.config.getShellPolicy?.() !== 'read-only') return undefined;
  if (
    input.toolName !== ToolNames.SHELL &&
    input.toolName !== ToolNames.MONITOR
  ) {
    return undefined;
  }
  const rawCommand =
    typeof input.params['command'] === 'string' ? input.params['command'] : '';
  const command =
    input.toolName === ToolNames.MONITOR
      ? normalizeMonitorCommand(rawCommand).safetyCommand
      : rawCommand;
  const directory = input.params['directory'];
  const cwd =
    typeof directory === 'string' && directory.length > 0
      ? directory
      : input.config.getTargetDir();
  let classification: ShellCommandSafety;
  try {
    classification = await classifyShellCommandSafetyInDirectory(
      withoutDevNullRedirects(command),
      cwd,
    );
  } catch {
    classification = 'unknown';
  }
  return classification === 'read-only'
    ? undefined
    : readOnlyShellBlockMessage(classification);
}

/**
 * Puts the read-only shell policy of an agent whose definition asks for it
 * on the config that agent's scheduler reads. Configs are derived through
 * the prototype chain, so a stamp on the agent's own config reaches what it
 * launches and nothing above it.
 */
export function stampReadOnlyShellPolicy(
  config: Config,
  definition: Pick<SubagentConfig, 'readOnlyShell'> | undefined,
): void {
  if (definition?.readOnlyShell) {
    config.getShellPolicy = () => 'read-only';
  }
}
