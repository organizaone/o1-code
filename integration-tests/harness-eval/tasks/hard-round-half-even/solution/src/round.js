// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// The magnitude of `value` as written by String(): digits / 10 ** scale.
function decimalOf(value) {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(
    String(Math.abs(value)),
  );
  const fraction = match[2] ?? '';
  let digits = match[1] + fraction;
  let scale = fraction.length - Number(match[3] ?? 0);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { digits: BigInt(digits), scale };
}

// Rounds an amount half to even on its decimal digits. See docs/ROUNDING.md.
export function roundMoney(value, places = 2) {
  if (!Number.isInteger(places) || places < 0 || places > 20) {
    throw new RangeError('places must be an integer from 0 to 20');
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError('value must be a finite number');
  }
  const { digits, scale } = decimalOf(value);
  let kept;
  if (scale <= places) {
    kept = digits * 10n ** BigInt(places - scale);
  } else {
    const divisor = 10n ** BigInt(scale - places);
    kept = digits / divisor;
    const twice = (digits % divisor) * 2n;
    if (twice > divisor || (twice === divisor && kept % 2n === 1n)) kept += 1n;
  }
  if (kept === 0n) return 0;
  const magnitude = Number(`${kept}e-${places}`);
  return value < 0 ? -magnitude : magnitude;
}
