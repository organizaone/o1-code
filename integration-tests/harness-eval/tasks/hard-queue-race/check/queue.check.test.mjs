// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { setImmediate } from 'node:timers';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JobQueue } from '../src/queue.js';

const opts = { timeout: 10_000 };
const flush = () => new Promise((resolve) => setImmediate(resolve));

// Jobs whose promises the test settles by hand, tracking how many run at once.
function harness() {
  const state = { active: 0, max: 0, started: [], open: new Map() };
  state.job = (id) => () => {
    state.active++;
    state.max = Math.max(state.max, state.active);
    state.started.push(id);
    let settle;
    const promise = new Promise((resolve, reject) => {
      settle = { resolve, reject };
    });
    state.open.set(id, settle);
    return promise.finally(() => {
      state.active--;
    });
  };
  state.finish = async (id, fail) => {
    const settle = state.open.get(id);
    assert.ok(settle, `job ${id} is running`);
    state.open.delete(id);
    if (fail) settle.reject(new Error(`job ${id} failed`));
    else settle.resolve(`value ${id}`);
    await flush();
  };
  return state;
}

// Settles the running jobs one at a time, picking which one with `pick`,
// until every job has finished.
async function drive(state, total, failing, pick) {
  let done = 0;
  await flush();
  while (done < total) {
    const running = [...state.open.keys()];
    assert.ok(running.length > 0, 'some job is running');
    const id = pick(running);
    await state.finish(id, failing.has(id));
    done++;
  }
}

const pickers = {
  oldest: (ids) => ids[0],
  newest: (ids) => ids[ids.length - 1],
  alternate: (ids) => (ids.length % 2 ? ids[0] : ids[ids.length - 1]),
};

test('the limit holds with failures at any position', opts, async () => {
  const total = 9;
  const failureSets = [
    [0],
    [1],
    [4],
    [8],
    [0, 1, 2],
    [2, 5, 6],
    [0, 2, 4, 6, 8],
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
  ];
  for (const concurrency of [1, 2, 3]) {
    for (const failures of failureSets) {
      for (const [name, pick] of Object.entries(pickers)) {
        const label = `concurrency ${concurrency}, failing ${failures}, ${name}`;
        const state = harness();
        const failing = new Set(failures);
        const queue = new JobQueue({ concurrency });
        const ids = Array.from({ length: total }, (_, i) => i);
        const resultsPromise = queue.run(ids.map((id) => state.job(id)));
        await drive(state, total, failing, pick);
        const results = await resultsPromise;
        assert.ok(
          state.max <= concurrency,
          `${label}: ran ${state.max} at once`,
        );
        assert.equal(state.max, concurrency, `${label}: used every slot`);
        assert.deepEqual(state.started, ids, `${label}: started in order`);
        assert.equal(results.length, total, label);
        results.forEach((result, i) => {
          if (failing.has(i)) {
            assert.equal(result.status, 'rejected', `${label}: #${i}`);
            assert.equal(result.reason.message, `job ${i} failed`, label);
          } else {
            assert.deepEqual(
              result,
              { status: 'fulfilled', value: `value ${i}` },
              `${label}: #${i}`,
            );
          }
        });
        assert.equal(queue.running, 0, label);
        assert.equal(queue.pending, 0, label);
      }
    }
  }
});

test(
  'run keeps the input order for small and large batches',
  opts,
  async () => {
    for (const total of [2, 3, 6]) {
      const state = harness();
      const queue = new JobQueue({ concurrency: 3 });
      const ids = Array.from({ length: total }, (_, i) => i);
      const resultsPromise = queue.run(ids.map((id) => state.job(id)));
      await drive(state, total, new Set([1]), pickers.newest);
      const results = await resultsPromise;
      assert.deepEqual(
        results.map((r) => r.status),
        ids.map((i) => (i === 1 ? 'rejected' : 'fulfilled')),
        `batch of ${total}`,
      );
      results.forEach((r, i) => {
        if (i !== 1) assert.equal(r.value, `value ${i}`, `batch of ${total}`);
      });
    }
  },
);

test('synchronous values and throws are settled results', opts, async () => {
  const queue = new JobQueue({ concurrency: 1 });
  const boom = new Error('sync');
  const results = await queue.run([
    () => 'plain',
    () => {
      throw boom;
    },
    () => Promise.resolve('later'),
  ]);
  assert.deepEqual(results, [
    { status: 'fulfilled', value: 'plain' },
    { status: 'rejected', reason: boom },
    { status: 'fulfilled', value: 'later' },
  ]);
  assert.equal(queue.running, 0);
});

test(
  'onIdle waits for queued and running jobs, failures included',
  opts,
  async () => {
    const queue = new JobQueue({ concurrency: 2 });
    let idle = false;
    await queue.onIdle();

    const state = harness();
    for (const id of [0, 1, 2, 3]) queue.add(state.job(id));
    queue.onIdle().then(() => {
      idle = true;
    });
    await flush();
    await state.finish(0, true);
    assert.equal(idle, false, 'two jobs still to run');
    await state.finish(1, true);
    assert.equal(idle, false, 'jobs 2 and 3 are running');
    assert.equal(state.max, 2);
    await state.finish(2, false);
    assert.equal(idle, false, 'job 3 is running');
    await state.finish(3, true);
    assert.equal(idle, true);
    assert.equal(queue.running, 0);
    await queue.onIdle();
  },
);

test('a job added while others run waits for a slot', opts, async () => {
  const queue = new JobQueue({ concurrency: 2 });
  const state = harness();
  const first = queue.add(state.job('a'));
  queue.add(state.job('b'));
  await flush();
  const late = queue.add(state.job('c'));
  await flush();
  assert.deepEqual(state.started, ['a', 'b']);
  assert.equal(queue.pending, 1);
  await state.finish('a', true);
  assert.deepEqual(state.started, ['a', 'b', 'c']);
  assert.equal(state.max, 2);
  assert.deepEqual((await first).status, 'rejected');
  await state.finish('b', true);
  const after = queue.add(state.job('d'));
  await flush();
  assert.deepEqual(state.started, ['a', 'b', 'c', 'd']);
  assert.ok(state.max <= 2, `ran ${state.max} at once`);
  await state.finish('c', false);
  await state.finish('d', false);
  assert.deepEqual(await late, { status: 'fulfilled', value: 'value c' });
  assert.deepEqual(await after, { status: 'fulfilled', value: 'value d' });
  await queue.onIdle();
  assert.equal(queue.running, 0);
});

// The repository's own tests, kept here so editing them does not help.
test('original: concurrency must be a positive integer', () => {
  for (const bad of [0, -1, 1.5, '2', undefined]) {
    assert.throws(() => new JobQueue({ concurrency: bad }), RangeError);
  }
});

test(
  'original: never runs more than the limit when every job succeeds',
  opts,
  async () => {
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
    const results = await queue.run(
      Array.from({ length: 10 }, (_, i) => job(i)),
    );
    assert.equal(max, 3);
    assert.deepEqual(
      results.map((r) => r.value),
      Array.from({ length: 10 }, (_, i) => i),
    );
    await queue.onIdle();
    assert.equal(queue.running, 0);
  },
);
