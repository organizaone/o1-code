// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// See docs/events.md for the timestamp format.
export function compareTimestamps(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
