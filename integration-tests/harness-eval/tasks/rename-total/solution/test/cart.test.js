// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeOrderTotal } from '../src/cart.js';
import { checkoutTotal } from '../src/checkout.js';
import { totalsReport } from '../src/report.js';

const items = [
  { priceCents: 250, quantity: 2 },
  { priceCents: 1000, quantity: 1 },
];

test('computeOrderTotal sums price times quantity', () => {
  assert.equal(computeOrderTotal(items), 1500);
});

test('checkoutTotal applies the discount', () => {
  assert.equal(checkoutTotal(items, 10), 1350);
});

test('totalsReport formats each cart', () => {
  assert.equal(totalsReport([{ id: 'a', items }]), 'a: $15.00');
});
