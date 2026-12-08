// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { computeOrderTotal } from './cart.js';

/** Applies a percentage discount to the cart total, rounding down. */
export function checkoutTotal(items, discountPercent = 0) {
  const total = computeOrderTotal(items);
  return Math.floor((total * (100 - discountPercent)) / 100);
}
