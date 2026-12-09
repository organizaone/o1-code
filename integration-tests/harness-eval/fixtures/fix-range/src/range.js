// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * Returns the integers from start (inclusive) to end (exclusive), moving by
 * step, which may be negative. An empty array when the range is empty.
 */
export function range(start, end, step = 1) {
  if (step === 0) throw new RangeError('step must not be 0');
  const out = [];
  if (step > 0) {
    for (let i = start; i <= end; i += step) out.push(i);
  } else {
    for (let i = start; i > end; i += step) out.push(i);
  }
  return out;
}
