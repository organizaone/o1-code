// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { COLUMNS } from './columns.js';

export { CURRENCY } from './money.js';

export const PRODUCTS = [
  { sku: 'BLT-08', name: 'Bolt M8', stock: 12000, priceCents: 12 },
  { sku: 'NUT-08', name: 'Nut M8', stock: 950, priceCents: 5 },
  { sku: 'WSH-08', name: 'Washer M8', stock: 0, priceCents: 3 },
  { sku: 'DRL-10', name: 'Drill bit 10 mm', stock: 14, priceCents: 649 },
  { sku: 'SAW-01', name: 'Hand saw', stock: 3, priceCents: 2499 },
];

export const LIST_COLUMNS = [COLUMNS.sku, COLUMNS.name, COLUMNS.stock];

export const REPORT_COLUMNS = [
  COLUMNS.sku,
  COLUMNS.name,
  COLUMNS.stock,
  COLUMNS.price,
  COLUMNS.value,
];
