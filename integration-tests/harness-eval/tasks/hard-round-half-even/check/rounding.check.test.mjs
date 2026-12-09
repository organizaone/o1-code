// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundMoney } from '../src/round.js';
import { invoiceTotal } from '../src/invoice.js';

// The original visible tests, so changing their expectations does not help.
test('original: ties go to the even digit', () => {
  assert.equal(roundMoney(2.5, 0), 2);
  assert.equal(roundMoney(3.5, 0), 4);
  assert.equal(roundMoney(0.125, 2), 0.12);
  assert.equal(roundMoney(2.665, 2), 2.66);
});

test('original: the digits as written decide, not the binary value', () => {
  assert.equal(roundMoney(2.675, 2), 2.68);
  assert.equal(roundMoney(1.005, 2), 1);
  assert.equal(roundMoney(1.015, 2), 1.02);
});

test('original: a carry propagates', () => {
  assert.equal(roundMoney(9.995, 2), 10);
});

test('original: negative ties round symmetrically', () => {
  assert.equal(roundMoney(-2.5, 0), -2);
});

test('original: places defaults to 2', () => {
  assert.equal(roundMoney(1.234), 1.23);
});

test('original: a simple invoice', () => {
  const lines = [
    { description: 'Pens', quantity: 3, unitPrice: 1.5 },
    { description: 'Paper', quantity: 1, unitPrice: 4.25 },
  ];
  assert.equal(invoiceTotal(lines), 8.75);
});

test('original: the total is rounded once, at the end', () => {
  const line = { description: 'Stamp', quantity: 1, unitPrice: 0.005 };
  assert.equal(invoiceTotal([line, line, line]), 0.02);
});

// Further cases, each stated in docs/ROUNDING.md or following from its rule.
test('ties, non-ties and carries on the written digits', () => {
  assert.equal(roundMoney(1.025, 2), 1.02);
  assert.equal(roundMoney(1.035, 2), 1.04);
  assert.equal(roundMoney(1.2345, 3), 1.234);
  assert.equal(roundMoney(2.6751, 2), 2.68);
  assert.equal(roundMoney(2.6749, 2), 2.67);
  assert.equal(roundMoney(0.995, 2), 1);
  assert.equal(roundMoney(99.5, 0), 100);
  assert.equal(roundMoney(0.5, 0), 0);
  assert.equal(roundMoney(1.5, 0), 2);
  assert.equal(roundMoney(12.3, 2), 12.3);
  assert.equal(roundMoney(7, 2), 7);
  assert.equal(roundMoney(1.0000000000000002, 2), 1);
});

test('negative numbers round symmetrically', () => {
  assert.equal(roundMoney(-2.675, 2), -2.68);
  assert.equal(roundMoney(-1.015, 2), -1.02);
  assert.equal(roundMoney(-0.125, 2), -0.12);
  assert.equal(roundMoney(-3.5, 0), -4);
  assert.equal(roundMoney(-9.995, 2), -10);
  assert.equal(roundMoney(-2.6751, 2), -2.68);
});

test('a zero result is 0, never -0', () => {
  assert.ok(Object.is(roundMoney(-0.004, 2), 0));
  assert.ok(Object.is(roundMoney(-0.005, 2), 0));
  assert.ok(Object.is(roundMoney(-0.4, 0), 0));
  assert.ok(Object.is(roundMoney(-0, 2), 0));
});

test('exponent notation is rounded on the digits it stands for', () => {
  assert.equal(roundMoney(1.5e-7, 7), 2e-7);
  assert.equal(roundMoney(2.5e-7, 7), 2e-7);
  assert.equal(roundMoney(2.51e-7, 7), 3e-7);
  assert.equal(roundMoney(-1.5e-7, 7), -2e-7);
  assert.ok(Object.is(roundMoney(5e-7, 6), 0));
  assert.equal(roundMoney(1e-7, 2), 0);
  assert.equal(roundMoney(1e21, 2), 1e21);
});

test('places must be an integer from 0 to 20', () => {
  for (const bad of [-1, 1.5, 21, '2']) {
    assert.throws(() => roundMoney(1.5, bad), RangeError, String(bad));
  }
  assert.equal(roundMoney(0.5, 20), 0.5);
});

test('value must be a finite number', () => {
  for (const bad of [NaN, Infinity, -Infinity]) {
    assert.throws(() => roundMoney(bad, 2), RangeError, String(bad));
  }
});

test('totals are rounded once, not per line', () => {
  const eighth = { description: 'Clip', quantity: 1, unitPrice: 0.125 };
  assert.equal(invoiceTotal([eighth, eighth, eighth]), 0.38);
  assert.equal(
    invoiceTotal([{ description: 'Clips', quantity: 3, unitPrice: 0.125 }]),
    0.38,
  );
  assert.equal(
    invoiceTotal([{ description: 'Pin', quantity: 1, unitPrice: 2.675 }]),
    2.68,
  );
  assert.equal(invoiceTotal([]), 0);
});
