// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { range } from '../src/range.js';

test('counts up, end excluded', () => {
  assert.deepEqual(range(0, 4), [0, 1, 2, 3]);
});

test('counts down, end excluded', () => {
  assert.deepEqual(range(3, 0, -1), [3, 2, 1]);
});
