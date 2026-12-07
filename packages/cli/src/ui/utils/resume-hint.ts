/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { isValidSessionId } from '../../config/session-id.js';

/**
 * Characters a name may hold to be echoed as paste-into-shell text: letters,
 * digits, combining marks, spaces and punctuation that stays literal inside
 * double quotes in bash, zsh, PowerShell and cmd. `$`, backticks, `"`, `\`,
 * `!` and `%` are excluded because one of those shells expands them there.
 */
const SHELL_SAFE_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._\-:,+@#/()'[\]]*$/u;

/** A name that needs no quotes in any of those shells. */
const BARE_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._-]*$/u;

/**
 * The session name as an argument of `o1-code --resume`, or undefined when
 * the session has no name or the name cannot be pasted into a shell safely.
 * A name shaped like a session ID is left out too: `--resume` would read it
 * as an ID instead of searching the titles.
 */
export function resumeNameArgument(
  name: string | undefined,
): string | undefined {
  const trimmed = name?.trim();
  if (!trimmed || !SHELL_SAFE_NAME.test(trimmed)) return undefined;
  if (isValidSessionId(trimmed)) return undefined;
  return BARE_NAME.test(trimmed) ? trimmed : `"${trimmed}"`;
}
