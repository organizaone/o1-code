// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { getProduct } from './catalog.js';
import { applyPromo, unitPriceFor } from './pricing.js';

// See docs/pricing.md.

const PROMOS = { SPRING10: { percent: 10 } };
const BULK_QTY = 10;
const BULK_FEE = 500;

function quoteLine({ id, qty }, promo) {
  let product = getProduct(id);
  if (promo) product = applyPromo(product, promo);
  const fees = product.fees;
  if (qty >= BULK_QTY) fees.push({ label: 'bulk handling', amount: BULK_FEE });
  const unitPrice = unitPriceFor(product, qty);
  const feeTotal = fees.reduce((sum, fee) => sum + fee.amount, 0);
  return {
    id,
    name: product.name,
    qty,
    unitPrice,
    fees,
    total: unitPrice * qty + feeTotal,
  };
}

export function buildQuote(items, { promo } = {}) {
  let found;
  if (promo !== undefined) {
    found = PROMOS[promo];
    if (!found) throw new Error(`unknown promo ${promo}`);
  }
  const lines = items.map((item) => quoteLine(item, found));
  return { lines, total: lines.reduce((sum, line) => sum + line.total, 0) };
}
