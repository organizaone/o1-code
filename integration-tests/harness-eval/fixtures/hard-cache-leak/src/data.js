// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

export const PRODUCTS = {
  p1: {
    id: 'p1',
    name: 'Desk lamp',
    tiers: [
      { minQty: 1, unitPrice: 2000 },
      { minQty: 10, unitPrice: 1800 },
    ],
    fees: [{ label: 'eco fee', amount: 100 }],
  },
  p2: {
    id: 'p2',
    name: 'LED bulb',
    tiers: [{ minQty: 1, unitPrice: 300 }],
    fees: [],
  },
};
