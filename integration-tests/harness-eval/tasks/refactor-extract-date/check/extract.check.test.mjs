// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import * as date from '../src/date.js';
import * as utils from '../src/utils.js';
import { reportPages } from '../src/report.js';
import { addDays } from '../src/schedule.js';

test('the date helpers live in src/date.js only', () => {
  assert.equal(typeof date.formatDate, 'function');
  assert.equal(typeof date.parseDate, 'function');
  assert.equal(utils.formatDate, undefined);
  assert.equal(utils.parseDate, undefined);
  assert.equal(typeof utils.clamp, 'function');
  assert.equal(typeof utils.chunk, 'function');
});

test('behavior is unchanged', () => {
  assert.equal(date.formatDate(date.parseDate('2026-02-28')), '2026-02-28');
  assert.throws(() => date.parseDate('2026-2-28'));
  assert.deepEqual(
    reportPages([{ date: new Date('2026-01-02T10:00:00Z'), amount: 5 }], 10),
    [['2026-01-02: 5']],
  );
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-01-01', 999), '2027-01-01');
});

test('nothing imports the date helpers from utils', () => {
  for (const dir of ['src', 'test']) {
    const base = new URL(`../${dir}/`, import.meta.url);
    for (const name of readdirSync(base)) {
      const text = readFileSync(new URL(name, base), 'utf8');
      for (const m of text.matchAll(
        /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g,
      )) {
        if (m[2].endsWith('utils.js')) {
          assert.doesNotMatch(m[1], /formatDate|parseDate/, `${dir}/${name}`);
        }
      }
    }
  }
});
