// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InsufficientFundsError } from '../src/ledger.js';
import { balanceReport } from '../src/report.js';

// Exported by three systems: the bank feed (UTC, milliseconds), the branch
// terminals (local time, +01:00) and the payroll batch (UTC, microseconds).
const EVENTS = [
  {
    id: 'e1',
    type: 'deposit',
    account: 'ana',
    amount: 10000,
    at: '2026-03-01T08:00:00.000Z',
  },
  {
    id: 'e2',
    type: 'transfer',
    account: 'ana',
    to: 'bea',
    amount: 2500,
    at: '2026-03-01T08:15:00.000Z',
  },
  {
    id: 'e3',
    type: 'deposit',
    account: 'caio',
    amount: 5000,
    at: '2026-03-01T10:00:00+01:00',
  },
  {
    id: 'e4',
    type: 'withdrawal',
    account: 'caio',
    amount: 3000,
    at: '2026-03-01T09:30:00.000Z',
  },
  {
    id: 'e5',
    type: 'deposit',
    account: 'bea',
    amount: 1200,
    at: '2026-03-02T07:00:00Z',
  },
  {
    id: 'e6',
    type: 'withdrawal',
    account: 'bea',
    amount: 3700,
    at: '2026-03-02T07:00:00.250000Z',
  },
  {
    id: 'e7',
    type: 'deposit',
    account: 'davi',
    amount: 800,
    at: '2026-03-03T13:00:00+01:00',
  },
  {
    id: 'e8',
    type: 'withdrawal',
    account: 'davi',
    amount: 800,
    at: '2026-03-03T12:00:00Z',
  },
  {
    id: 'e9',
    type: 'transfer',
    account: 'ana',
    to: 'davi',
    amount: 1000,
    at: '2026-03-03T12:30:00.5Z',
  },
];

test('the balance report', () => {
  assert.deepEqual(balanceReport(EVENTS), [
    { account: 'ana', balance: 6500 },
    { account: 'bea', balance: 0 },
    { account: 'caio', balance: 2000 },
    { account: 'davi', balance: 1000 },
  ]);
});

test('an overdraft is refused', () => {
  assert.throws(
    () =>
      balanceReport([
        {
          id: 'x1',
          type: 'deposit',
          account: 'eva',
          amount: 100,
          at: '2026-03-01T08:00:00Z',
        },
        {
          id: 'x2',
          type: 'withdrawal',
          account: 'eva',
          amount: 101,
          at: '2026-03-01T08:00:01Z',
        },
      ]),
    InsufficientFundsError,
  );
});
