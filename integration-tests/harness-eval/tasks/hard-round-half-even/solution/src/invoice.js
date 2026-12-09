// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { roundMoney } from './round.js';

export function lineAmount(line) {
  return line.quantity * line.unitPrice;
}

// Rounded once, at the end. See docs/ROUNDING.md.
export function invoiceTotal(lines) {
  let total = 0;
  for (const line of lines) total += lineAmount(line);
  return roundMoney(total, 2);
}
