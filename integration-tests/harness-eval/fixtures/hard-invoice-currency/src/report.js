// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { InvoiceError } from './errors.js';

// 123456 cents -> "1234.56".
export function formatAmount(cents) {
  return `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

export function totals(invoices) {
  if (invoices.length === 0) {
    throw new InvoiceError('EMPTY_REPORT', 'there are no invoices to add up');
  }
  let amount = 0;
  for (const invoice of invoices) amount += invoice.amount;
  return { count: invoices.length, amount };
}

export function formatTotals(invoices) {
  const { count, amount } = totals(invoices);
  return `${count} invoice${count === 1 ? '' : 's'}, total ${formatAmount(amount)}`;
}
