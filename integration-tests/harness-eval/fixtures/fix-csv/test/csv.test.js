// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.js';

test('plain rows', () => {
  assert.deepEqual(parseCsv('a,b\n1,2\n'), [
    ['a', 'b'],
    ['1', '2'],
  ]);
});

test('a quoted field keeps its comma', () => {
  assert.deepEqual(parseCsv('name,city\n"Doe, Jane",Lisbon'), [
    ['name', 'city'],
    ['Doe, Jane', 'Lisbon'],
  ]);
});
