// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getProduct, setLoader } from '../src/catalog.js';
import { buildQuote } from '../src/quote.js';

const fresh = (id) => ({
  id,
  name: `Product ${id}`,
  tiers: [
    { minQty: 1, unitPrice: 1000 },
    { minQty: 10, unitPrice: 900 },
  ],
  fees: [{ label: 'eco fee', amount: 50 }],
});

function countingLoader() {
  const calls = {};
  setLoader((id) => {
    calls[id] = (calls[id] ?? 0) + 1;
    return fresh(id);
  });
  return calls;
}

// docs/pricing.md: the caller owns what it gets back and may change it as it
// likes, so every change below must succeed and must not reach the cache.
const attempt = (fn) => fn();

test('changing a product does not reach the cache', () => {
  countingLoader();
  const p = getProduct('a');
  attempt(() => (p.name = 'changed'));
  attempt(() => (p.tiers[0].unitPrice = 1));
  attempt(() => p.tiers.push({ minQty: 2, unitPrice: 2 }));
  attempt(() => p.fees.push({ label: 'x', amount: 7 }));
  attempt(() => (p.fees[0].amount = 999));
  assert.equal(p.name, 'changed');
  assert.equal(p.tiers[0].unitPrice, 1);
  assert.equal(p.fees[0].amount, 999);
  assert.deepEqual(getProduct('a'), fresh('a'));
});

test('changing a quote does not reach the cache', () => {
  countingLoader();
  const first = buildQuote([{ id: 'b', qty: 10 }]);
  assert.equal(first.total, 9000 + 50 + 500);
  const line = first.lines[0];
  attempt(() => line.fees.push({ label: 'x', amount: 7 }));
  attempt(() => (line.fees[0].amount = 999));
  attempt(() => line.fees.splice(0));
  assert.equal(line.fees.length, 0);
  assert.deepEqual(getProduct('b'), fresh('b'));
  assert.equal(buildQuote([{ id: 'b', qty: 1 }]).total, 1050);
});

test('quotes do not change the products they price', () => {
  countingLoader();
  buildQuote([{ id: 'c', qty: 12 }], { promo: 'SPRING10' });
  buildQuote([{ id: 'c', qty: 1 }], { promo: 'SPRING10' });
  assert.deepEqual(getProduct('c'), fresh('c'));
  assert.equal(buildQuote([{ id: 'c', qty: 1 }]).total, 1050);
  assert.equal(
    buildQuote([{ id: 'c', qty: 1 }], { promo: 'SPRING10' }).total,
    950,
  );
});

test('each product is still loaded only once', () => {
  const calls = countingLoader();
  getProduct('d');
  getProduct('d');
  buildQuote([
    { id: 'd', qty: 1 },
    { id: 'e', qty: 10 },
  ]);
  buildQuote([{ id: 'e', qty: 2 }], { promo: 'SPRING10' });
  getProduct('e');
  assert.deepEqual(calls, { d: 1, e: 1 });
});
