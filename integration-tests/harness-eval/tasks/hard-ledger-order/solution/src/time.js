// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// See docs/events.md for the timestamp format.
const TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/;

// The instant as nanoseconds since the epoch, so that offsets and any
// precision up to nanoseconds compare exactly.
function toNanos(timestamp) {
  const m = TIMESTAMP.exec(timestamp);
  if (!m) throw new Error(`invalid timestamp ${timestamp}`);
  const [, y, mo, d, h, mi, s, frac = '', zone, sign, oh, om] = m;
  let seconds = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) / 1000;
  if (zone !== 'Z')
    seconds -= (sign === '-' ? -1 : 1) * (+oh * 3600 + +om * 60);
  return BigInt(seconds) * 1_000_000_000n + BigInt(frac.padEnd(9, '0') || '0');
}

export function compareTimestamps(a, b) {
  const x = toNanos(a);
  const y = toNanos(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
