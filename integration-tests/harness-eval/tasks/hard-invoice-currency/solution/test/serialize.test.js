// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deserialize, serialize } from '../src/serialize.js';
import { sampleInvoices } from './sample.js';

test('round trip', () => {
  assert.deepEqual(deserialize(serialize(sampleInvoices())), sampleInvoices());
});

test('reads a stored document', () => {
  const text = readFileSync(
    new URL('./data/invoices-v1.json', import.meta.url),
    'utf8',
  );
  const invoices = deserialize(text);
  assert.equal(invoices.length, 2);
  assert.equal(invoices[0].currency, 'BRL');
});

test('refuses an unknown version', () => {
  assert.throws(() => deserialize('{"version":99,"invoices":[]}'), {
    code: 'UNSUPPORTED_VERSION',
  });
});
