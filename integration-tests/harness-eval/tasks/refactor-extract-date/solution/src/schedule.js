// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { clamp } from './utils.js';
import { formatDate, parseDate } from './date.js';

/** The date `days` after `start` (YYYY-MM-DD), with days limited to 0..365. */
export function addDays(start, days) {
  const date = parseDate(start);
  date.setUTCDate(date.getUTCDate() + clamp(days, 0, 365));
  return formatDate(date);
}
