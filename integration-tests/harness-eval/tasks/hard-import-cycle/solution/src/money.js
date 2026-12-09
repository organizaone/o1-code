// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

export const CURRENCY = 'EUR';

// 123456 cents -> "1,234.56".
export function formatCents(cents) {
  const units = String(Math.trunc(cents / 100)).replace(
    /\B(?=(\d{3})+$)/g,
    ',',
  );
  return `${units}.${String(cents % 100).padStart(2, '0')}`;
}
