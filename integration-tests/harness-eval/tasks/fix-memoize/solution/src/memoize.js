// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/**
 * Wraps an async function so calls with the same arguments share one result.
 * Arguments are compared by their JSON form. A call that is still running is
 * shared with later identical calls; a call that rejected is not remembered,
 * so the next identical call tries again.
 */
export function memoizeAsync(fn) {
  const cache = new Map();
  return (...args) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const promise = Promise.resolve().then(() => fn(...args));
    cache.set(key, promise);
    promise.catch(() => cache.delete(key));
    return promise;
  };
}
