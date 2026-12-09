// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * One page of items. `page` counts from 1. Returns the page's items, the page
 * number, the total number of pages (0 for no items) and whether a later page
 * has items.
 */
export function paginate(items, page, size) {
  const start = (page - 1) * size;
  const totalPages = Math.ceil(items.length / size);
  return {
    items: items.slice(start, start + size),
    page,
    totalPages,
    hasMore: page < totalPages,
  };
}
