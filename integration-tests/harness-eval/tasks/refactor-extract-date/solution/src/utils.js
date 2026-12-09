// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Limits n to the range [min, max]. */
export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/** Splits an array into arrays of at most size items. */
export function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
