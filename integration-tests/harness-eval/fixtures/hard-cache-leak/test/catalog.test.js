// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getProduct, setLoader } from '../src/catalog.js';

test('a product is loaded once', () => {
  let calls = 0;
  setLoader((id) => {
    calls += 1;
    return { id, name: id, tiers: [{ minQty: 1, unitPrice: 1 }], fees: [] };
  });
  getProduct('x');
  getProduct('x');
  assert.equal(calls, 1);
  setLoader();
});

test('an unknown product throws', () => {
  assert.throws(() => getProduct('nope'), /unknown product/);
});
