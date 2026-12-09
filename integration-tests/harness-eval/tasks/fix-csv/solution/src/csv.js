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
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || (c === '\r' && text[i + 1] === '\n')) {
      if (c === '\r') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
