// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { paginate } from './paginate.js';

export const PRODUCTS = Array.from({ length: 125 }, (_, i) => ({ id: i + 1 }));

/**
 * GET /products. Query strings: `page` (default 1; anything below 1 counts as
 * 1) and `size` (default 10, at most 50). A page past the end has no items.
 */
export function listProducts(query = {}) {
  const page = Number(query.page ?? 0);
  const size = Number(query.size ?? 10);
  return paginate(PRODUCTS, page, size);
}
