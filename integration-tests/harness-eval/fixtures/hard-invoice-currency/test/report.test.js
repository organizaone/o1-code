// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTotals, totals } from '../src/report.js';
import { sampleInvoices } from './sample.js';

test('adds up the invoices', () => {
  assert.deepEqual(totals(sampleInvoices()), { count: 2, amount: 1349 });
  assert.equal(formatTotals(sampleInvoices()), '2 invoices, total 13.49');
});

test('refuses an empty report', () => {
  assert.throws(() => totals([]), { code: 'EMPTY_REPORT' });
});
