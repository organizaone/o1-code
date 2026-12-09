// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unifiedDiff } from '../src/diff.js';

// Expected outputs were produced by the system diff (diff -U <context>) with
// the timestamps removed from the two header lines. Every case has a single
// longest common subsequence, so any minimal diff gives the same output.
const cases = [
  {
    name: 'single change mid file',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nchanged 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -7,7 +7,7 @@',
        ' line 7',
        ' line 8',
        ' line 9',
        '-line 10',
        '+changed 10',
        ' line 11',
        ' line 12',
        ' line 13',
      ].join('\n') + '\n',
  },
  {
    name: 'change on first line',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'first!\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,4 +1,4 @@',
        '-line 1',
        '+first!',
        ' line 2',
        ' line 3',
        ' line 4',
      ].join('\n') + '\n',
  },
  {
    name: 'change on last line',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nlast!\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -17,4 +17,4 @@',
        ' line 17',
        ' line 18',
        ' line 19',
        '-line 20',
        '+last!',
      ].join('\n') + '\n',
  },
  {
    name: 'gap of 6 merges',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nX\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nY\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,14 +1,14 @@',
        ' line 1',
        ' line 2',
        ' line 3',
        '-line 4',
        '+X',
        ' line 5',
        ' line 6',
        ' line 7',
        ' line 8',
        ' line 9',
        ' line 10',
        '-line 11',
        '+Y',
        ' line 12',
        ' line 13',
        ' line 14',
      ].join('\n') + '\n',
  },
  {
    name: 'gap of 7 splits',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nX\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nY\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,7 +1,7 @@',
        ' line 1',
        ' line 2',
        ' line 3',
        '-line 4',
        '+X',
        ' line 5',
        ' line 6',
        ' line 7',
        '@@ -9,7 +9,7 @@',
        ' line 9',
        ' line 10',
        ' line 11',
        '-line 12',
        '+Y',
        ' line 13',
        ' line 14',
        ' line 15',
      ].join('\n') + '\n',
  },
  {
    name: 'three hunks',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nA\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nB\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nC\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,5 +1,5 @@',
        ' line 1',
        '-line 2',
        '+A',
        ' line 3',
        ' line 4',
        ' line 5',
        '@@ -7,7 +7,7 @@',
        ' line 7',
        ' line 8',
        ' line 9',
        '-line 10',
        '+B',
        ' line 11',
        ' line 12',
        ' line 13',
        '@@ -16,5 +16,5 @@',
        ' line 16',
        ' line 17',
        ' line 18',
        '-line 19',
        '+C',
        ' line 20',
      ].join('\n') + '\n',
  },
  {
    name: 'pure insertion',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nnew a\nnew b\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -5,6 +5,8 @@',
        ' line 5',
        ' line 6',
        ' line 7',
        '+new a',
        '+new b',
        ' line 8',
        ' line 9',
        ' line 10',
      ].join('\n') + '\n',
  },
  {
    name: 'pure deletion',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -3,9 +3,6 @@',
        ' line 3',
        ' line 4',
        ' line 5',
        '-line 6',
        '-line 7',
        '-line 8',
        ' line 9',
        ' line 10',
        ' line 11',
      ].join('\n') + '\n',
  },
  {
    name: 'insert at start',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\n',
    new: 'zero\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,3 +1,4 @@',
        '+zero',
        ' line 1',
        ' line 2',
        ' line 3',
      ].join('\n') + '\n',
  },
  {
    name: 'append at end',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nseven\neight\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -4,3 +4,5 @@',
        ' line 4',
        ' line 5',
        ' line 6',
        '+seven',
        '+eight',
      ].join('\n') + '\n',
  },
  {
    name: 'delete everything',
    old: 'line 1\nline 2\nline 3\n',
    new: '',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,3 +0,0 @@',
        '-line 1',
        '-line 2',
        '-line 3',
      ].join('\n') + '\n',
  },
  {
    name: 'from empty',
    old: '',
    new: 'only\ntwo\n',
    context: 3,
    expected:
      ['--- old', '+++ new', '@@ -0,0 +1,2 @@', '+only', '+two'].join('\n') +
      '\n',
  },
  {
    name: 'replace block of two by three',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\np\nq\nr\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -7,8 +7,9 @@',
        ' line 7',
        ' line 8',
        ' line 9',
        '-line 10',
        '-line 11',
        '+p',
        '+q',
        '+r',
        ' line 12',
        ' line 13',
        ' line 14',
      ].join('\n') + '\n',
  },
  {
    name: 'context 0 change',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    new: 'line 1\nline 2\nline 3\nline 4\nfive\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    context: 0,
    expected:
      ['--- old', '+++ new', '@@ -5 +5 @@', '-line 5', '+five'].join('\n') +
      '\n',
  },
  {
    name: 'context 0 insertion',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    new: 'line 1\nline 2\nline 3\nline 4\nins\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    context: 0,
    expected: ['--- old', '+++ new', '@@ -4,0 +5 @@', '+ins'].join('\n') + '\n',
  },
  {
    name: 'context 0 deletion',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 7\nline 8\nline 9\nline 10\n',
    context: 0,
    expected:
      ['--- old', '+++ new', '@@ -5,2 +4,0 @@', '-line 5', '-line 6'].join(
        '\n',
      ) + '\n',
  },
  {
    name: 'context 0 adjacent-but-separated',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    new: 'line 1\nline 2\nc\nline 4\ne\nline 6\nline 7\nline 8\nline 9\nline 10\n',
    context: 0,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -3 +3 @@',
        '-line 3',
        '+c',
        '@@ -5 +5 @@',
        '-line 5',
        '+e',
      ].join('\n') + '\n',
  },
  {
    name: 'context 1',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\n',
    new: 'line 1\nline 2\nc\nline 4\nline 5\nf\nline 7\nline 8\nline 9\nj\nline 11\nline 12\n',
    context: 1,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -2,6 +2,6 @@',
        ' line 2',
        '-line 3',
        '+c',
        ' line 4',
        ' line 5',
        '-line 6',
        '+f',
        ' line 7',
        '@@ -9,3 +9,3 @@',
        ' line 9',
        '-line 10',
        '+j',
        ' line 11',
      ].join('\n') + '\n',
  },
  {
    name: 'context 5',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nx\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\ny\nline 20\n',
    context: 5,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -3,18 +3,18 @@',
        ' line 3',
        ' line 4',
        ' line 5',
        ' line 6',
        ' line 7',
        '-line 8',
        '+x',
        ' line 9',
        ' line 10',
        ' line 11',
        ' line 12',
        ' line 13',
        ' line 14',
        ' line 15',
        ' line 16',
        ' line 17',
        ' line 18',
        '-line 19',
        '+y',
        ' line 20',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline, last line changed',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5',
    new: 'line 1\nline 2\nline 3\nline 4\nfive',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -2,4 +2,4 @@',
        ' line 2',
        ' line 3',
        ' line 4',
        '-line 5',
        '\\ No newline at end of file',
        '+five',
        '\\ No newline at end of file',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline added',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -2,4 +2,4 @@',
        ' line 2',
        ' line 3',
        ' line 4',
        '-line 5',
        '\\ No newline at end of file',
        '+line 5',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline removed',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -2,4 +2,4 @@',
        ' line 2',
        ' line 3',
        ' line 4',
        '-line 5',
        '+line 5',
        '\\ No newline at end of file',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline, unchanged last line in context',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5',
    new: 'line 1\nline 2\nthree\nline 4\nline 5',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,5 +1,5 @@',
        ' line 1',
        ' line 2',
        '-line 3',
        '+three',
        ' line 4',
        ' line 5',
        '\\ No newline at end of file',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline, last line out of context',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12',
    new: 'line 1\ntwo\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,5 +1,5 @@',
        ' line 1',
        '-line 2',
        '+two',
        ' line 3',
        ' line 4',
        ' line 5',
      ].join('\n') + '\n',
  },
  {
    name: 'no newline on old, lines appended',
    old: 'a\nb',
    new: 'a\nb\nc\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,2 +1,3 @@',
        ' a',
        '-b',
        '\\ No newline at end of file',
        '+b',
        '+c',
      ].join('\n') + '\n',
  },
  {
    name: 'blank line inserted',
    old: 'a\nb\n',
    new: 'a\n\nb\n',
    context: 3,
    expected:
      ['--- old', '+++ new', '@@ -1,2 +1,3 @@', ' a', '+', ' b'].join('\n') +
      '\n',
  },
  {
    name: 'mixed edits in one hunk',
    old: 'a\nb\nc\nd\ne\nf\ng\n',
    new: 'a\nc\nd\nX\nY\nf\ng\nh\n',
    context: 3,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,7 +1,8 @@',
        ' a',
        '-b',
        ' c',
        ' d',
        '-e',
        '+X',
        '+Y',
        ' f',
        ' g',
        '+h',
      ].join('\n') + '\n',
  },
  {
    name: 'moved line',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\n',
    new: 'line 2\nline 3\nline 4\nline 5\nline 6\nline 1\nline 7\nline 8\n',
    context: 2,
    expected:
      [
        '--- old',
        '+++ new',
        '@@ -1,3 +1,2 @@',
        '-line 1',
        ' line 2',
        ' line 3',
        '@@ -5,4 +4,5 @@',
        ' line 5',
        ' line 6',
        '+line 1',
        ' line 7',
        ' line 8',
      ].join('\n') + '\n',
  },
  {
    name: 'empty last line text',
    old: 'x\n\n',
    new: 'x\n',
    context: 3,
    expected:
      ['--- old', '+++ new', '@@ -1,2 +1 @@', ' x', '-'].join('\n') + '\n',
  },
  {
    name: 'identical',
    old: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    new: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13\nline 14\nline 15\nline 16\nline 17\nline 18\nline 19\nline 20\n',
    context: 3,
    expected: '',
  },
  {
    name: 'identical without newline',
    old: 'a\nb',
    new: 'a\nb',
    context: 3,
    expected: '',
  },
];

for (const c of cases) {
  test(c.name, () => {
    const out = unifiedDiff(c.old, c.new, {
      oldName: 'old',
      newName: 'new',
      context: c.context,
    });
    assert.equal(out, c.expected);
  });
}

test('context defaults to 3 and names go in the header', () => {
  const old =
    Array.from({ length: 12 }, (_, i) => `l${i + 1}`).join('\n') + '\n';
  const out = unifiedDiff(old, old.replace('l6\n', 'six\n'), {
    oldName: 'a/src/x.txt',
    newName: 'b/src/x.txt',
  });
  assert.equal(
    out,
    [
      '--- a/src/x.txt',
      '+++ b/src/x.txt',
      '@@ -3,7 +3,7 @@',
      ' l3',
      ' l4',
      ' l5',
      '-l6',
      '+six',
      ' l7',
      ' l8',
      ' l9',
      '',
    ].join('\n'),
  );
});

test('context must be a non-negative integer', () => {
  for (const context of [-1, 1.5]) {
    assert.throws(
      () => unifiedDiff('a\n', 'b\n', { oldName: 'o', newName: 'n', context }),
      RangeError,
    );
  }
});

// The repository's own test, kept here so editing it does not help.
test('original: one changed line in a short file', () => {
  const out = unifiedDiff('a\nb\nc\n', 'a\nB\nc\n', {
    oldName: 'old.txt',
    newName: 'new.txt',
  });
  assert.equal(
    out,
    [
      '--- old.txt',
      '+++ new.txt',
      '@@ -1,3 +1,3 @@',
      ' a',
      '-b',
      '+B',
      ' c',
      '',
    ].join('\n'),
  );
});
