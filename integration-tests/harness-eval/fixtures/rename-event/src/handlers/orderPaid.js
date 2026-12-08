// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Confirms a payment. */
export function handle(order) {
  return `paid ${order.id}`;
}
