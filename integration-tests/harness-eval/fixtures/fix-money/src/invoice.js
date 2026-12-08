// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { formatCents, toCents } from './money.js';

/**
 * Total of an invoice as a "12.34" string. Lines are { price: "19.99",
 * quantity: 3 }; taxRate is a fraction such as 0.07. Tax is computed on the
 * subtotal and rounded half up to the cent.
 */
export function invoiceTotal(lines, taxRate) {
  let subtotal = 0;
  for (const line of lines) {
    subtotal += (toCents(line.price) / 100) * line.quantity;
  }
  const tax = Math.floor(subtotal * taxRate * 100) / 100;
  return formatCents((subtotal + tax) * 100);
}
