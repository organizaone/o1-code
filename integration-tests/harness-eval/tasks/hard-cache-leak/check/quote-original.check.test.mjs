// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuote } from '../src/quote.js';

test('a single lamp', () => {
  const quote = buildQuote([{ id: 'p1', qty: 1 }]);
  assert.equal(quote.lines[0].unitPrice, 2000);
  assert.equal(quote.total, 2100);
});

test('SPRING10 takes 10% off', () => {
  const quote = buildQuote([{ id: 'p1', qty: 1 }], { promo: 'SPRING10' });
  assert.equal(quote.lines[0].unitPrice, 1800);
  assert.equal(quote.total, 1900);
});

test('ten lamps use the bulk tier and pay bulk handling', () => {
  const quote = buildQuote([{ id: 'p1', qty: 10 }]);
  assert.equal(quote.lines[0].unitPrice, 1800);
  assert.deepEqual(
    quote.lines[0].fees.map((fee) => fee.label),
    ['eco fee', 'bulk handling'],
  );
  assert.equal(quote.total, 18600);
});

test('a quote with two lines', () => {
  const quote = buildQuote([
    { id: 'p2', qty: 2 },
    { id: 'p1', qty: 1 },
  ]);
  assert.deepEqual(
    quote.lines.map((line) => line.total),
    [600, 2100],
  );
  assert.equal(quote.total, 2700);
});

test('an unknown promo is refused', () => {
  assert.throws(
    () => buildQuote([{ id: 'p1', qty: 1 }], { promo: 'NOPE' }),
    /unknown promo/,
  );
});
