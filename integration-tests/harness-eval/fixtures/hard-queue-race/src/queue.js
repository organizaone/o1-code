// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// A promise job queue with a concurrency limit. See docs/QUEUE.md.
export class JobQueue {
  #concurrency;
  #running = 0;
  #queue = [];
  #idleWaiters = [];

  constructor({ concurrency } = {}) {
    if (!Number.isInteger(concurrency) || concurrency < 1) {
      throw new RangeError('concurrency must be a positive integer');
    }
    this.#concurrency = concurrency;
  }

  get running() {
    return this.#running;
  }

  get pending() {
    return this.#queue.length;
  }

  add(job) {
    return new Promise((resolve) => {
      this.#queue.push({ job, resolve });
      this.#drain();
    });
  }

  async run(jobs) {
    // A batch that fits in the free slots starts at once and needs no
    // bookkeeping.
    if (jobs.length <= this.#concurrency - this.#running) {
      return Promise.all(jobs.map((job) => this.add(job)));
    }
    const results = [];
    await Promise.all(
      jobs.map((job) => this.add(job).then((result) => results.push(result))),
    );
    return results;
  }

  onIdle() {
    if (this.#isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.#idleWaiters.push(resolve));
  }

  #isIdle() {
    return this.#running === 0 && this.#queue.length === 0;
  }

  #drain() {
    while (this.#running < this.#concurrency && this.#queue.length > 0) {
      const { job, resolve } = this.#queue.shift();
      this.#running++;
      this.#start(job, resolve);
    }
    if (this.#isIdle()) {
      const waiters = this.#idleWaiters.splice(0);
      for (const wake of waiters) wake();
    }
  }

  #start(job, resolve) {
    let promise;
    try {
      promise = Promise.resolve(job());
    } catch (error) {
      promise = Promise.reject(error);
    }
    promise
      .then(
        (value) => resolve({ status: 'fulfilled', value }),
        (reason) => this.#fail(reason, resolve),
      )
      .finally(() => {
        this.#release();
        this.#drain();
      });
  }

  #fail(reason, resolve) {
    // Give the slot back before reporting, so a failure never holds up the
    // jobs behind it.
    this.#release();
    resolve({ status: 'rejected', reason });
  }

  #release() {
    this.#running--;
  }
}
