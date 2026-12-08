// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listProducts } from '../src/api.js';

test('first page by default', () => {
  const r = listProducts();
  assert.deepEqual(
    r.items.map((p) => p.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  assert.equal(r.page, 1);
  assert.equal(r.totalPages, 13);
  assert.equal(r.hasMore, true);
});

test('last page', () => {
  const r = listProducts({ page: '13', size: '10' });
  assert.deepEqual(
    r.items.map((p) => p.id),
    [121, 122, 123, 124, 125],
  );
  assert.equal(r.hasMore, false);
});
