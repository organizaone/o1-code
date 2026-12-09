// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { LIST_COLUMNS, PRODUCTS } from '../catalog.js';
import { renderTable } from '../table.js';

export function run() {
  return renderTable(LIST_COLUMNS, PRODUCTS);
}
