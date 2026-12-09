# JobQueue

`JobQueue` (in `src/queue.js`) runs asynchronous jobs with a concurrency limit.
A job is a function that takes no arguments and returns a value or a promise.

## Constructor

`new JobQueue({ concurrency })`: `concurrency` is a positive integer, the
largest number of jobs that may be running at the same time. Anything else
throws a `RangeError`.

A job is _running_ from the moment the queue calls it until the promise it
returned settles (or until it throws, for a job that throws synchronously).

## Methods

- `add(job)`: queues one job and returns a promise for its outcome. The job
  starts as soon as fewer than `concurrency` jobs are running, in the order the
  jobs were added. The returned promise never rejects; it resolves to a
  settled-result object:
  - `{ status: 'fulfilled', value }` when the job's promise fulfils, or
  - `{ status: 'rejected', reason }` when it rejects or the job throws.
    Jobs may be added at any time, including while other jobs are running; a job
    added then waits for a free slot like any other.
- `run(jobs)`: adds every job in the array and resolves, once all of them have
  settled, to an array of their settled-result objects **in the same order as
  `jobs`**, whatever order they finished in. It never rejects because a job
  failed.
- `onIdle()`: a promise that resolves once nothing is queued and nothing is
  running. If the queue is already idle, it resolves right away.

## Guarantees

- Never more than `concurrency` jobs are running at once, whether jobs succeed
  or fail.
- A failed job frees its slot exactly like a successful one: the next queued
  job starts in its place.
- `running` and `pending` are read-only properties with the number of jobs
  running and the number waiting for a slot.
