// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { stockValue } from '../columns.js';
import { CURRENCY, PRODUCTS, REPORT_COLUMNS } from '../catalog.js';
import { formatCents } from '../money.js';
import { renderTable } from '../table.js';

export function run() {
  const inStock = PRODUCTS.filter((p) => p.stock > 0);
  const total = inStock.reduce((sum, p) => sum + stockValue(p), 0);
  const outOfStock = PRODUCTS.length - inStock.length;
  return (
    renderTable(REPORT_COLUMNS, inStock) +
    '\n' +
    `Total value: ${formatCents(total)} ${CURRENCY}\n` +
    `Out of stock: ${outOfStock} product${outOfStock === 1 ? '' : 's'}\n`
  );
}
