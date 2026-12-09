// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

export function unitPriceFor(product, qty) {
  let best;
  for (const tier of product.tiers) {
    if (tier.minQty <= qty && (!best || tier.minQty > best.minQty)) best = tier;
  }
  if (!best) throw new Error(`no price for ${product.id} x ${qty}`);
  return best.unitPrice;
}

export function applyPromo(product, promo) {
  for (const tier of product.tiers) {
    tier.unitPrice = Math.round((tier.unitPrice * (100 - promo.percent)) / 100);
  }
  return product;
}
