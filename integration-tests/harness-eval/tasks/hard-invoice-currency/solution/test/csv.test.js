// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '../src/csv.js';
import { sampleInvoices } from './sample.js';

test('exports a header and one row per invoice', () => {
  assert.equal(
    toCsv(sampleInvoices()),
    'id,customer,amount,currency,issuedAt\n' +
      'A-1,"Acme, Inc.",12.50,BRL,2026-03-01\n' +
      'A-2,Globex,0.99,BRL,2026-03-02\n',
  );
});
