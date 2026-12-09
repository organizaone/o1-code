// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import * as cart from '../src/cart.js';
import { checkoutTotal } from '../src/checkout.js';
import { totalsReport } from '../src/report.js';

const items = [{ priceCents: 199, quantity: 3 }];

test('the function has the new name and the old one is gone', () => {
  assert.equal(typeof cart.computeOrderTotal, 'function');
  assert.equal(cart.calcTotal, undefined);
  assert.equal(cart.computeOrderTotal(items), 597);
});

test('callers still work', () => {
  assert.equal(checkoutTotal(items, 50), 298);
  assert.equal(totalsReport([{ id: 'b', items }]), 'b: $5.97');
});

test('no file under src or test mentions the old name', () => {
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) visit(path);
      else {
        assert.doesNotMatch(
          readFileSync(path, 'utf8'),
          /calcTotal/,
          path.pathname,
        );
      }
    }
  };
  visit(new URL('../src/', import.meta.url));
  visit(new URL('../test/', import.meta.url));
});
