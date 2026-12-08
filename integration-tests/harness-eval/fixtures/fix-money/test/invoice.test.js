// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceTotal } from '../src/invoice.js';

test('three items with 7% tax', () => {
  assert.equal(invoiceTotal([{ price: '19.99', quantity: 3 }], 0.07), '64.17');
});
