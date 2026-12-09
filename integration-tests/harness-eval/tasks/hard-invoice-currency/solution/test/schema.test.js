// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertInvoice, validateInvoice } from '../src/schema.js';
import { sampleInvoices } from './sample.js';

test('a valid invoice has no errors', () => {
  assert.deepEqual(validateInvoice(sampleInvoices()[0]), []);
});

test('errors name the field', () => {
  const invoice = { ...sampleInvoices()[0], amount: 12.5, customer: undefined };
  assert.deepEqual(validateInvoice(invoice), [
    'customer: is required',
    'amount: must be a non-negative integer (cents)',
  ]);
});

test('currency is a three-letter uppercase code', () => {
  const invoice = { ...sampleInvoices()[0], currency: 'eur' };
  assert.deepEqual(validateInvoice(invoice), [
    'currency: must be an ISO 4217 code of three uppercase letters',
  ]);
});

test('assertInvoice throws INVALID_INVOICE with the details', () => {
  assert.throws(
    () => assertInvoice({}),
    (error) => {
      assert.equal(error.code, 'INVALID_INVOICE');
      assert.ok(error.details.includes('id: is required'));
      return true;
    },
  );
});
