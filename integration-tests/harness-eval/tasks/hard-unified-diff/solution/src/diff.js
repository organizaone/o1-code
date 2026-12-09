// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

const NO_NEWLINE = '\\ No newline at end of file';

// Lines with whether each ends in a newline; only the last one may not.
function splitLines(text) {
  if (text === '') return [];
  const parts = text.split('\n');
  const last = parts.pop();
  const lines = parts.map((line) => ({ text: line, newline: true }));
  if (last !== '') lines.push({ text: last, newline: false });
  return lines;
}

const same = (a, b) => a.text === b.text && a.newline === b.newline;

// A minimal edit script from a longest common subsequence: a list of
// { kind: ' ' | '-' | '+', line, oldIndex, newIndex }, with each run of
// deletions before the insertions that replace it.
function editScript(a, b) {
  const n = a.length;
  const m = b.length;
  const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = same(a[i], b[j])
        ? lcs[i + 1][j + 1] + 1
        : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  const dels = [];
  const adds = [];
  const flush = () => {
    ops.push(...dels.splice(0), ...adds.splice(0));
  };
  while (i < n || j < m) {
    if (
      i < n &&
      j < m &&
      same(a[i], b[j]) &&
      lcs[i][j] === lcs[i + 1][j + 1] + 1
    ) {
      flush();
      ops.push({ kind: ' ', line: a[i], oldIndex: i++, newIndex: j++ });
    } else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) {
      dels.push({ kind: '-', line: a[i], oldIndex: i++, newIndex: j });
    } else {
      adds.push({ kind: '+', line: b[j], oldIndex: i, newIndex: j++ });
    }
  }
  flush();
  return ops;
}

function range(start, count) {
  if (count === 1) return String(start + 1);
  return `${count === 0 ? start : start + 1},${count}`;
}

/**
 * A unified diff of two texts, line by line, in the format of `diff -u`.
 * The exact output is specified in docs/DIFF.md.
 *
 * @param {string} oldText
 * @param {string} newText
 * @param {{ oldName: string, newName: string, context?: number }} options
 * @returns {string}
 */
export function unifiedDiff(
  oldText,
  newText,
  { oldName, newName, context = 3 },
) {
  if (!Number.isInteger(context) || context < 0) {
    throw new RangeError('context must be a non-negative integer');
  }
  const ops = editScript(splitLines(oldText), splitLines(newText));
  const changes = [];
  ops.forEach((op, index) => {
    if (op.kind !== ' ') changes.push(index);
  });
  if (changes.length === 0) return '';

  // Group changes whose surrounding context would overlap or touch.
  const groups = [];
  let first = changes[0];
  let last = changes[0];
  for (const index of changes.slice(1)) {
    if (index - last - 1 <= 2 * context) last = index;
    else {
      groups.push([first, last]);
      first = last = index;
    }
  }
  groups.push([first, last]);

  const out = [`--- ${oldName}`, `+++ ${newName}`];
  for (const [from, to] of groups) {
    const start = Math.max(0, from - context);
    const end = Math.min(ops.length - 1, to + context);
    const hunk = ops.slice(start, end + 1);
    const oldCount = hunk.filter((op) => op.kind !== '+').length;
    const newCount = hunk.filter((op) => op.kind !== '-').length;
    out.push(
      `@@ -${range(hunk[0].oldIndex, oldCount)} +${range(hunk[0].newIndex, newCount)} @@`,
    );
    for (const op of hunk) {
      out.push(op.kind + op.line.text);
      if (!op.line.newline) out.push(NO_NEWLINE);
    }
  }
  return out.join('\n') + '\n';
}
