// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunk, clamp } from '../src/utils.js';
import { formatDate, parseDate } from '../src/date.js';
import { reportPages } from '../src/report.js';
import { addDays } from '../src/schedule.js';

test('clamp and chunk', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]);
});

test('dates', () => {
  assert.equal(formatDate(parseDate('2026-02-28')), '2026-02-28');
  assert.throws(() => parseDate('28/02/2026'));
});

test('report and schedule', () => {
  assert.deepEqual(
    reportPages([{ date: new Date('2026-01-02T10:00:00Z'), amount: 5 }], 10),
    [['2026-01-02: 5']],
  );
  assert.equal(addDays('2026-02-27', 2), '2026-03-01');
});
