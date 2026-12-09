// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { chunk } from './utils.js';
import { formatDate } from './date.js';

/** Pages of report lines, "date: amount", pageSize lines each. */
export function reportPages(entries, pageSize) {
  return chunk(
    entries.map((e) => `${formatDate(e.date)}: ${e.amount}`),
    pageSize,
  );
}
