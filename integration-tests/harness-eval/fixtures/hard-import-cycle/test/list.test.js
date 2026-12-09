// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS } from '../src/catalog.js';
import { run } from '../src/commands/list.js';

test('lists every product with its stock', () => {
  const lines = run().split('\n');
  assert.equal(lines[0], 'SKU     Product          Stock');
  assert.equal(lines.length, PRODUCTS.length + 3);
  assert.equal(lines[4], 'WSH-08  Washer M8            0');
});
