// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LRUCache } from '../src/lru.js';

test('evicts the least recently used entry', () => {
  const c = new LRUCache(1).set('a', 1).set('b', 2);
  assert.deepEqual(c.keys(), ['b']);
});
