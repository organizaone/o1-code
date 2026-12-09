// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { InvoiceError } from './errors.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Each rule returns the problem with the value, or null when it is fine.
const RULES = {
  id: (v) =>
    typeof v === 'string' && v.length > 0 ? null : 'must be a non-empty string',
  customer: (v) =>
    typeof v === 'string' && v.trim().length > 0
      ? null
      : 'must be a non-empty string',
  amount: (v) =>
    Number.isInteger(v) && v >= 0
      ? null
      : 'must be a non-negative integer (cents)',
  currency: (v) =>
    typeof v === 'string' && /^[A-Z]{3}$/.test(v)
      ? null
      : 'must be an ISO 4217 code of three uppercase letters',
  issuedAt: (v) =>
    typeof v === 'string' && DATE.test(v)
      ? null
      : 'must be a date in YYYY-MM-DD form',
};

export const FIELDS = Object.keys(RULES);

// Returns the field errors of an invoice, in field order; empty when valid.
export function validateInvoice(invoice) {
  const errors = [];
  for (const [field, rule] of Object.entries(RULES)) {
    const value = invoice?.[field];
    if (value === undefined) {
      errors.push(`${field}: is required`);
      continue;
    }
    const problem = rule(value);
    if (problem) errors.push(`${field}: ${problem}`);
  }
  return errors;
}

export function assertInvoice(invoice) {
  const errors = validateInvoice(invoice);
  if (errors.length > 0) {
    throw new InvoiceError(
      'INVALID_INVOICE',
      `invalid invoice: ${errors.join('; ')}`,
      errors,
    );
  }
  return invoice;
}
