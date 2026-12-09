// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceTotal } from '../src/invoice.js';

test('a simple invoice', () => {
  const lines = [
    { description: 'Pens', quantity: 3, unitPrice: 1.5 },
    { description: 'Paper', quantity: 1, unitPrice: 4.25 },
  ];
  assert.equal(invoiceTotal(lines), 8.75);
});

test('the total is rounded once, at the end', () => {
  const line = { description: 'Stamp', quantity: 1, unitPrice: 0.005 };
  assert.equal(invoiceTotal([line, line, line]), 0.02);
});
