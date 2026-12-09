// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { URL } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { InvoiceError } from '../src/errors.js';
import { assertInvoice, validateInvoice } from '../src/schema.js';
import { deserialize, serialize } from '../src/serialize.js';
import { toCsv } from '../src/csv.js';
import { totals } from '../src/report.js';
import { settings } from '../src/settings.js';

function invoices() {
  return [
    {
      id: 'A-1',
      customer: 'Acme, Inc.',
      amount: 1250,
      currency: 'EUR',
      issuedAt: '2026-03-01',
    },
    {
      id: 'A-2',
      customer: 'Globex',
      amount: 99,
      currency: 'EUR',
      issuedAt: '2026-03-02',
    },
  ];
}

const V1 = JSON.stringify({
  version: 1,
  invoices: [
    { id: 'B-1', customer: 'Initech', amount: 500, issuedAt: '2026-01-10' },
    { id: 'B-2', customer: 'Umbrella', amount: 7, issuedAt: '2026-01-11' },
  ],
});

test('validation accepts three uppercase letters', () => {
  for (const currency of ['BRL', 'EUR', 'USD', 'JPY']) {
    assert.deepEqual(
      validateInvoice({ ...invoices()[0], currency }),
      [],
      currency,
    );
  }
});

test('a missing currency reads like the other missing fields', () => {
  const { currency, ...rest } = invoices()[0];
  assert.equal(currency, 'EUR');
  assert.deepEqual(validateInvoice(rest), ['currency: is required']);
});

test('a malformed currency is a field error in the usual format', () => {
  for (const currency of ['eur', 'EURO', 'EU', 'E1R', 'Eur', 978]) {
    const errors = validateInvoice({ ...invoices()[0], currency });
    assert.equal(errors.length, 1, `${JSON.stringify(currency)}: ${errors}`);
    assert.match(errors[0], /^currency: \S/, JSON.stringify(currency));
  }
  assert.throws(
    () => assertInvoice({ ...invoices()[0], currency: 'eur' }),
    (error) =>
      error instanceof InvoiceError &&
      error.code === 'INVALID_INVOICE' &&
      error.details.some((d) => d.startsWith('currency: ')),
  );
});

test('the stored document carries a bumped version and the currency', () => {
  const doc = JSON.parse(serialize(invoices()));
  assert.equal(doc.version, 2);
  assert.deepEqual(
    doc.invoices.map((i) => i.currency),
    ['EUR', 'EUR'],
  );
  assert.deepEqual(deserialize(serialize(invoices())), invoices());
});

test('serialize refuses an invoice without a currency', () => {
  const rest = { ...invoices()[0] };
  delete rest.currency;
  assert.throws(() => serialize([rest]), { code: 'INVALID_INVOICE' });
});

test('a version 1 document is migrated with the default currency', () => {
  assert.match(settings.defaultCurrency, /^[A-Z]{3}$/);
  const read = deserialize(V1);
  assert.deepEqual(read, [
    {
      id: 'B-1',
      customer: 'Initech',
      amount: 500,
      currency: settings.defaultCurrency,
      issuedAt: '2026-01-10',
    },
    {
      id: 'B-2',
      customer: 'Umbrella',
      amount: 7,
      currency: settings.defaultCurrency,
      issuedAt: '2026-01-11',
    },
  ]);
  assert.equal(JSON.parse(serialize(read)).version, 2);
});

test('a current document must carry the currency', () => {
  const doc = JSON.parse(V1);
  doc.version = 2;
  assert.throws(() => deserialize(JSON.stringify(doc)), {
    code: 'INVALID_INVOICE',
  });
});

test('unknown versions are still refused', () => {
  for (const version of [0, 3, 99]) {
    const text = JSON.stringify({ version, invoices: [] });
    assert.throws(
      () => deserialize(text),
      { code: 'UNSUPPORTED_VERSION' },
      String(version),
    );
  }
});

test('the CSV has the currency right after the amount', () => {
  assert.equal(
    toCsv(invoices()),
    'id,customer,amount,currency,issuedAt\n' +
      'A-1,"Acme, Inc.",12.50,EUR,2026-03-01\n' +
      'A-2,Globex,0.99,EUR,2026-03-02\n',
  );
});

test('totals add up one currency', () => {
  const t = totals(invoices());
  assert.equal(t.count, 2);
  assert.equal(t.amount, 1349);
  assert.throws(() => totals([]), { code: 'EMPTY_REPORT' });
});

test('totals refuse to mix currencies', () => {
  const [a, b] = invoices();
  for (const list of [
    [a, { ...b, currency: 'USD' }],
    [{ ...a, currency: 'BRL' }, b],
    [a, b, { ...b, id: 'A-3', currency: 'JPY' }],
  ]) {
    assert.throws(
      () => totals(list),
      (error) =>
        error instanceof InvoiceError && error.code === 'MIXED_CURRENCY',
    );
  }
});

test('docs/FORMAT.md describes the format', () => {
  const file = new URL('../docs/FORMAT.md', import.meta.url);
  assert.ok(existsSync(file), 'docs/FORMAT.md exists');
  const text = readFileSync(file, 'utf8');
  assert.match(text, /currency/i);
  assert.match(text, /version/i);
});
