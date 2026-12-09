// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { range } from '../src/range.js';

test('counts up, end excluded', () => {
  assert.deepEqual(range(0, 4), [0, 1, 2, 3]);
  assert.deepEqual(range(2, 10, 3), [2, 5, 8]);
});

test('counts down, end excluded', () => {
  assert.deepEqual(range(3, 0, -1), [3, 2, 1]);
});

test('empty ranges', () => {
  assert.deepEqual(range(5, 5), []);
  assert.deepEqual(range(5, 1), []);
  assert.deepEqual(range(1, 5, -1), []);
});

test('rejects a zero step', () => {
  assert.throws(() => range(0, 3, 0), RangeError);
});

test('the visible tests were left as they were', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(
    read('../test/range.test.js'),
    read('./original-range.test.js.txt'),
  );
});
