// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/csv.js';

test('plain rows, with and without a final line break', () => {
  assert.deepEqual(parseCsv('a,b\n1,2\n'), [
    ['a', 'b'],
    ['1', '2'],
  ]);
  assert.deepEqual(parseCsv('a,b\n1,2'), [
    ['a', 'b'],
    ['1', '2'],
  ]);
});

test('quoted fields', () => {
  assert.deepEqual(parseCsv('"Doe, Jane",Lisbon'), [['Doe, Jane', 'Lisbon']]);
  assert.deepEqual(parseCsv('"say ""hi""",x'), [['say "hi"', 'x']]);
  assert.deepEqual(parseCsv('"two\nlines",y\nz,w'), [
    ['two\nlines', 'y'],
    ['z', 'w'],
  ]);
});

test('CRLF rows and empty fields', () => {
  assert.deepEqual(parseCsv('a,,c\r\n,,\r\n'), [
    ['a', '', 'c'],
    ['', '', ''],
  ]);
  assert.deepEqual(parseCsv('"a\r\nb",c\r\n'), [['a\r\nb', 'c']]);
});

test('empty input has no rows', () => {
  assert.deepEqual(parseCsv(''), []);
});
