// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// Renders rows as a plain-text table, one line per row, columns two spaces apart.
export function renderTable(columns, rows) {
  const cells = rows.map((row) => columns.map((column) => column.cell(row)));
  const widths = columns.map((column, i) =>
    Math.max(column.title.length, ...cells.map((line) => line[i].length)),
  );
  const pad = (text, i) =>
    columns[i].align === 'right'
      ? text.padStart(widths[i])
      : text.padEnd(widths[i]);
  const line = (texts) => texts.map(pad).join('  ').trimEnd();
  const rule = widths.map((w) => '-'.repeat(w)).join('  ');
  return (
    [line(columns.map((c) => c.title)), rule, ...cells.map(line)].join('\n') +
    '\n'
  );
}
