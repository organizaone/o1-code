// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatCents, toCents } from '../src/money.js';
import { invoiceTotal } from '../src/invoice.js';

test('toCents is exact', () => {
  assert.equal(toCents('19.99'), 1999);
  assert.equal(toCents('0.29'), 29);
  assert.equal(toCents('10'), 1000);
});

test('formatCents', () => {
  assert.equal(formatCents(6417), '64.17');
  assert.equal(formatCents(5), '0.05');
});

test('invoice totals', () => {
  assert.equal(invoiceTotal([{ price: '19.99', quantity: 3 }], 0.07), '64.17');
  assert.equal(
    invoiceTotal(
      [
        { price: '0.10', quantity: 3 },
        { price: '0.20', quantity: 1 },
      ],
      0,
    ),
    '0.50',
  );
  assert.equal(
    invoiceTotal(
      [
        { price: '10.00', quantity: 1 },
        { price: '0.50', quantity: 1 },
      ],
      0.07,
    ),
    '11.24',
  );
  assert.equal(invoiceTotal([], 0.2), '0.00');
});
