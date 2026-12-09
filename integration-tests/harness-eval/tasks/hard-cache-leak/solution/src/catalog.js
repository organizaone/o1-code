// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { PRODUCTS } from './data.js';

// See docs/pricing.md.

function defaultLoader(id) {
  const product = PRODUCTS[id];
  if (!product) throw new Error(`unknown product ${id}`);
  return product;
}

const cache = new Map();
let loader = defaultLoader;

export function setLoader(fn) {
  loader = fn ?? defaultLoader;
  cache.clear();
}

// The cache keeps its own copy and hands out copies, so no caller can change
// what the next one gets.
export function getProduct(id) {
  if (!cache.has(id)) cache.set(id, structuredClone(loader(id)));
  return structuredClone(cache.get(id));
}
