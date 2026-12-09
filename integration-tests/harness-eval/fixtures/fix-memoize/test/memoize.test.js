// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoizeAsync } from '../src/memoize.js';

test('concurrent identical calls run the function once', async () => {
  let calls = 0;
  const slow = memoizeAsync(async (x) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return x * 2;
  });
  const results = await Promise.all([slow(2), slow(2), slow(2)]);
  assert.deepEqual(results, [4, 4, 4]);
  assert.equal(calls, 1);
});
