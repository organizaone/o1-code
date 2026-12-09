// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// Must not import catalog.js: catalog.js reads COLUMNS while it loads.
import { CURRENCY, formatCents } from './money.js';

export function stockValue(product) {
  return product.stock * product.priceCents;
}

export const COLUMNS = {
  sku: { title: 'SKU', align: 'left', cell: (p) => p.sku },
  name: { title: 'Product', align: 'left', cell: (p) => p.name },
  stock: { title: 'Stock', align: 'right', cell: (p) => String(p.stock) },
  price: {
    title: 'Price',
    align: 'right',
    cell: (p) => `${formatCents(p.priceCents)} ${CURRENCY}`,
  },
  value: {
    title: 'Value',
    align: 'right',
    cell: (p) => `${formatCents(stockValue(p))} ${CURRENCY}`,
  },
};
