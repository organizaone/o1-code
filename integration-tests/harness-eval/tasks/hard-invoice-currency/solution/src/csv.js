// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { formatAmount } from './report.js';

// The column order is part of the format: see docs/FORMAT.md.
const COLUMNS = ['id', 'customer', 'amount', 'currency', 'issuedAt'];

function cell(value) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function row(invoice) {
  return COLUMNS.map((column) =>
    cell(column === 'amount' ? formatAmount(invoice.amount) : invoice[column]),
  ).join(',');
}

export function toCsv(invoices) {
  return [COLUMNS.join(','), ...invoices.map(row)].join('\n') + '\n';
}
