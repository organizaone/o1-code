// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Formats a Date as YYYY-MM-DD in UTC. */
export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

/** Parses YYYY-MM-DD as a UTC date; throws on anything else. */
export function parseDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`bad date: ${text}`);
  return new Date(`${text}T00:00:00Z`);
}
