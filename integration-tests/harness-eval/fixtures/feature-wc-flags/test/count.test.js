// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { count } from '../src/count.js';

test('counts', () => {
  assert.deepEqual(count('one two\nthree\n'), {
    lines: 2,
    words: 3,
    chars: 14,
  });
});
