// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoizeAsync } from '../src/memoize.js';
import { makeUserLookup } from '../src/users.js';
import { setTimeout } from 'node:timers';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test('concurrent identical calls run the function once', async () => {
  let calls = 0;
  const f = memoizeAsync(async (x) => {
    calls += 1;
    await tick();
    return x * 2;
  });
  assert.deepEqual(await Promise.all([f(2), f(2), f(3)]), [4, 4, 6]);
  assert.equal(calls, 2);
  assert.equal(await f(2), 4);
  assert.equal(calls, 2);
});

test('every argument is part of the key', async () => {
  let calls = 0;
  const f = memoizeAsync(async (a, b) => {
    calls += 1;
    return `${a}:${b}`;
  });
  assert.equal(await f(1, 'x'), '1:x');
  assert.equal(await f(1, 'y'), '1:y');
  assert.equal(await f(1, 'x'), '1:x');
  assert.equal(calls, 2);
});

test('a rejected call is retried, and its callers all see the rejection', async () => {
  let calls = 0;
  const f = memoizeAsync(async () => {
    calls += 1;
    await tick();
    if (calls === 1) throw new Error('boom');
    return 'ok';
  });
  const results = await Promise.allSettled([f(), f()]);
  assert.deepEqual(
    results.map((r) => r.status),
    ['rejected', 'rejected'],
  );
  assert.equal(await f(), 'ok');
  assert.equal(calls, 2);
});

test('the user lookup separates regions', async () => {
  const seen = [];
  const lookup = makeUserLookup({
    fetchUser: async (id, region) => {
      seen.push(`${id}/${region}`);
      return { id, region };
    },
  });
  await lookup(1);
  await lookup(1, 'us');
  await lookup(1);
  assert.deepEqual(seen, ['1/eu', '1/us']);
});
