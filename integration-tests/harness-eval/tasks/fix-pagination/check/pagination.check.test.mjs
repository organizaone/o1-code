// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../src/paginate.js';
import { listProducts } from '../src/api.js';

const ids = (r) => r.items.map((p) => p.id);

test('paginate counts pages from 1', () => {
  const items = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ];
  assert.deepEqual(paginate(items, 1, 10), {
    items: items.slice(0, 10),
    page: 1,
    totalPages: 2,
    hasMore: true,
  });
  assert.deepEqual(paginate(items, 2, 10), {
    items: items.slice(10),
    page: 2,
    totalPages: 2,
    hasMore: false,
  });
  assert.deepEqual(paginate([], 1, 10), {
    items: [],
    page: 1,
    totalPages: 0,
    hasMore: false,
  });
  assert.deepEqual(paginate(items, 5, 10).items, []);
  assert.equal(paginate(items, 5, 10).hasMore, false);
});

test('the API applies its defaults and limits', () => {
  assert.deepEqual(ids(listProducts()), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(listProducts().totalPages, 13);
  assert.equal(listProducts({ page: '0' }).page, 1);
  assert.equal(listProducts({ page: '-3' }).page, 1);
  assert.equal(listProducts({ page: '2', size: '12' }).hasMore, true);
  assert.deepEqual(
    ids(listProducts({ page: '11', size: '12' })),
    [121, 122, 123, 124, 125],
  );
  assert.equal(listProducts({ page: '11', size: '12' }).hasMore, false);
  assert.deepEqual(ids(listProducts({ page: '99' })), []);
});

test('size is capped at 50', () => {
  const r = listProducts({ size: '1000' });
  assert.equal(r.items.length, 50);
  assert.equal(r.totalPages, 3);
});
