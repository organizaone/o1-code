// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * A unified diff of two texts, line by line, in the format of `diff -u`.
 * The exact output is specified in docs/DIFF.md.
 *
 * @param {string} oldText
 * @param {string} newText
 * @param {{ oldName: string, newName: string, context?: number }} options
 * @returns {string}
 */
/* eslint-disable @typescript-eslint/no-unused-vars -- a stub: the task implements it */
export function unifiedDiff(
  oldText,
  newText,
  { oldName, newName, context = 3 },
) {
  throw new Error('not implemented');
}
/* eslint-enable @typescript-eslint/no-unused-vars */
