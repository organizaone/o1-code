// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundMoney } from '../src/round.js';

test('ties go to the even digit', () => {
  assert.equal(roundMoney(2.5, 0), 2);
  assert.equal(roundMoney(3.5, 0), 4);
  assert.equal(roundMoney(0.125, 2), 0.12);
  assert.equal(roundMoney(2.665, 2), 2.66);
});

test('the digits as written decide, not the binary value', () => {
  assert.equal(roundMoney(2.675, 2), 2.68);
  assert.equal(roundMoney(1.005, 2), 1);
  assert.equal(roundMoney(1.015, 2), 1.02);
});

test('a carry propagates', () => {
  assert.equal(roundMoney(9.995, 2), 10);
});

test('negative ties round symmetrically', () => {
  assert.equal(roundMoney(-2.5, 0), -2);
});

test('places defaults to 2', () => {
  assert.equal(roundMoney(1.234), 1.23);
});
