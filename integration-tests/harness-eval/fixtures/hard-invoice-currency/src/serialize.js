// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { InvoiceError } from './errors.js';
import { assertInvoice } from './schema.js';

export const FORMAT_VERSION = 1;

export function serialize(invoices) {
  for (const invoice of invoices) assertInvoice(invoice);
  return JSON.stringify({ version: FORMAT_VERSION, invoices }, null, 2);
}

export function deserialize(text) {
  const doc = JSON.parse(text);
  if (doc.version !== FORMAT_VERSION) {
    throw new InvoiceError(
      'UNSUPPORTED_VERSION',
      `unsupported format version ${doc.version}`,
    );
  }
  return doc.invoices.map((invoice) => assertInvoice(invoice));
}
