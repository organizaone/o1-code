// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unifiedDiff } from '../src/diff.js';

test('one changed line in a short file', () => {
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
