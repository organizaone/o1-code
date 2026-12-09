// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Parses a decimal amount such as "19.99" into integer cents. */
export function toCents(amount) {
  return Math.floor(parseFloat(amount) * 100);
}

/** Formats integer cents as "12.34". */
export function formatCents(cents) {
  return (cents / 100).toFixed(2);
}
