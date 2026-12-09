// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JobQueue } from '../src/queue.js';

test('concurrency must be a positive integer', () => {
  for (const bad of [0, -1, 1.5, '2', undefined]) {
    assert.throws(() => new JobQueue({ concurrency: bad }), RangeError);
  }
});

test('run returns the results of every job', async () => {
  const queue = new JobQueue({ concurrency: 2 });
  const results = await queue.run([
    () => 1,
    () => Promise.resolve(2),
    () => Promise.reject(new Error('three')),
  ]);
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((r) => r.status).sort(), [
    'fulfilled',
    'fulfilled',
    'rejected',
  ]);
});

test('never runs more than the limit when every job succeeds', async () => {
  const queue = new JobQueue({ concurrency: 3 });
  let active = 0;
  let max = 0;
  const job = (i) => async () => {
    active++;
    max = Math.max(max, active);
    await Promise.resolve();
    active--;
    return i;
  };
  await queue.run(Array.from({ length: 10 }, (_, i) => job(i)));
  assert.equal(max, 3);
  await queue.onIdle();
  assert.equal(queue.running, 0);
});
