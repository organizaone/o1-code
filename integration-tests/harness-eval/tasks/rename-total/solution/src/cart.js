// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Sums price times quantity over the items of a cart, in cents. */
export function computeOrderTotal(items) {
  return items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
}
