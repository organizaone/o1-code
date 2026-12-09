// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay, sortEvents } from '../src/ledger.js';
import { compareTimestamps } from '../src/time.js';

const order = (a, b) => Math.sign(compareTimestamps(a, b));

test('mixed fractional precision', () => {
  assert.equal(order('2026-03-01T10:00:00Z', '2026-03-01T10:00:00.5Z'), -1);
  assert.equal(order('2026-03-01T10:00:00.5Z', '2026-03-01T10:00:00Z'), 1);
  assert.equal(
    order('2026-03-01T10:00:00.5Z', '2026-03-01T10:00:00.500000Z'),
    0,
  );
  assert.equal(order('2026-03-01T10:00:00Z', '2026-03-01T10:00:00.000Z'), 0);
  assert.equal(order('2026-03-01T10:00:00.25Z', '2026-03-01T10:00:00.3Z'), -1);
  assert.equal(order('2026-03-01T10:00:00.99Z', '2026-03-01T10:00:01Z'), -1);
});

test('full precision beyond milliseconds', () => {
  assert.equal(
    order('2026-03-01T10:00:00.0001Z', '2026-03-01T10:00:00.0002Z'),
    -1,
  );
  assert.equal(
    order('2026-03-01T10:00:00.000000002Z', '2026-03-01T10:00:00.000000001Z'),
    1,
  );
  assert.equal(
    order('2026-03-01T10:00:00.1234Z', '2026-03-01T10:00:00.123400000Z'),
    0,
  );
});

test('UTC offsets', () => {
  assert.equal(order('2026-03-01T10:00:00+01:00', '2026-03-01T09:30:00Z'), -1);
  assert.equal(order('2026-03-01T10:00:00+01:00', '2026-03-01T09:00:00Z'), 0);
  assert.equal(
    order('2026-03-01T06:00:00-03:00', '2026-03-01T09:00:00.001Z'),
    -1,
  );
  assert.equal(order('2026-03-01T23:30:00-03:00', '2026-03-02T01:00:00Z'), 1);
  assert.equal(order('2026-03-02T00:15:00+05:30', '2026-03-01T18:45:00Z'), 0);
  assert.equal(
    order('2026-03-01T10:00:00.5+01:00', '2026-03-01T09:00:00.4Z'),
    1,
  );
});

test('events at the same instant keep their input order', () => {
  const events = [
    { id: 'a', at: '2026-03-01T10:00:00+01:00' },
    { id: 'b', at: '2026-03-01T09:00:00.000Z' },
    { id: 'c', at: '2026-03-01T08:59:59.999999999Z' },
    { id: 'd', at: '2026-03-01T04:00:00-05:00' },
    { id: 'e', at: '2026-03-01T09:00:00Z' },
  ];
  assert.deepEqual(
    sortEvents(events).map((e) => e.id),
    ['c', 'a', 'b', 'd', 'e'],
  );
  const reversed = [...events].reverse();
  assert.deepEqual(
    sortEvents(reversed).map((e) => e.id),
    ['c', 'e', 'd', 'b', 'a'],
  );
});

test('replay follows the instants, not the text', () => {
  const balances = replay([
    {
      id: 'w',
      type: 'withdrawal',
      account: 'z',
      amount: 70,
      at: '2026-05-01T12:00:00.000001Z',
    },
    {
      id: 'd2',
      type: 'deposit',
      account: 'z',
      amount: 50,
      at: '2026-05-01T09:00:00-03:00',
    },
    {
      id: 'd1',
      type: 'deposit',
      account: 'z',
      amount: 50,
      at: '2026-05-01T12:00:00Z',
    },
  ]);
  assert.equal(balances.get('z'), 30);
});
