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

/** Formats a Date as YYYY-MM-DD in UTC. */
export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

/** Parses YYYY-MM-DD as a UTC date; throws on anything else. */
export function parseDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`bad date: ${text}`);
  return new Date(`${text}T00:00:00Z`);
}
