// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// Rounds an amount to `places` decimal places. See docs/ROUNDING.md.
export function roundMoney(value, places = 2) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
