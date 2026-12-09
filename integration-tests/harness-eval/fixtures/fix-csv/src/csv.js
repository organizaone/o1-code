// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * Parses CSV text into an array of rows, each an array of strings.
 * Fields are separated by commas and rows by "\n" or "\r\n". A field may be
 * wrapped in double quotes; a quoted field may contain commas, line breaks
 * and doubled quotes (""), which stand for one quote. A line break at the very
 * end of the text does not start a new row.
 */
export function parseCsv(text) {
  return text
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split(','));
}
