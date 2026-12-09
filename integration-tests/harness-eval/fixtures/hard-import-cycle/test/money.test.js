// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatCents } from '../src/money.js';

test('formats cents with thousands separators', () => {
  assert.equal(formatCents(5), '0.05');
  assert.equal(formatCents(123456), '1,234.56');
  assert.equal(formatCents(100000000), '1,000,000.00');
});
