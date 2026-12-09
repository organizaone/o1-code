// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS } from '../src/catalog.js';
import { run } from '../src/commands/report.js';

test('reports the value of the products in stock', () => {
  assert.equal(PRODUCTS.filter((p) => p.stock === 0).length, 1);
  assert.equal(
    run(),
    [
      'SKU     Product          Stock      Price         Value',
      '------  ---------------  -----  ---------  ------------',
      'BLT-08  Bolt M8          12000   0.12 EUR  1,440.00 EUR',
      'NUT-08  Nut M8             950   0.05 EUR     47.50 EUR',
      'DRL-10  Drill bit 10 mm     14   6.49 EUR     90.86 EUR',
      'SAW-01  Hand saw             3  24.99 EUR     74.97 EUR',
      '',
      'Total value: 1,653.33 EUR',
      'Out of stock: 1 product',
      '',
    ].join('\n'),
  );
});
