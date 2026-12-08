// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { computeOrderTotal } from './cart.js';

/** One line per cart: its id and its total formatted as currency. */
export function totalsReport(carts) {
  return carts
    .map(
      (cart) =>
        `${cart.id}: $${(computeOrderTotal(cart.items) / 100).toFixed(2)}`,
    )
    .join('\n');
}
