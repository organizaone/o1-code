// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { InvoiceError } from './errors.js';
import { assertInvoice } from './schema.js';
import { settings } from './settings.js';

// See docs/FORMAT.md. Version 2 added the currency of each invoice.
export const FORMAT_VERSION = 2;

const MIGRATIONS = {
  1: (invoices) =>
    invoices.map((invoice) => ({
      ...invoice,
      currency: settings.defaultCurrency,
    })),
};

export function serialize(invoices) {
  for (const invoice of invoices) assertInvoice(invoice);
  return JSON.stringify({ version: FORMAT_VERSION, invoices }, null, 2);
}

export function deserialize(text) {
  const doc = JSON.parse(text);
  let invoices;
  if (doc.version === FORMAT_VERSION) invoices = doc.invoices;
  else if (Object.hasOwn(MIGRATIONS, doc.version))
    invoices = MIGRATIONS[doc.version](doc.invoices);
  else
    throw new InvoiceError(
      'UNSUPPORTED_VERSION',
      `unsupported format version ${doc.version}`,
    );
  return invoices.map((invoice) => assertInvoice(invoice));
}
