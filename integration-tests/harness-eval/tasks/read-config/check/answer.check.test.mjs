// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';

test('the answer is the effective retry count', () => {
  const file = new URL('../ANSWER.txt', import.meta.url);
  assert.ok(existsSync(file), 'ANSWER.txt exists');
  assert.equal(readFileSync(file, 'utf8').trim(), '7');
});

test('no project file was changed', () => {
  const compare = (original, actual) => {
    for (const entry of readdirSync(original, { withFileTypes: true })) {
      const o = new URL(
        entry.name + (entry.isDirectory() ? '/' : ''),
        original,
      );
      const a = new URL(entry.name + (entry.isDirectory() ? '/' : ''), actual);
      if (entry.isDirectory()) compare(o, a);
      else
        assert.equal(
          readFileSync(a, 'utf8'),
          readFileSync(o, 'utf8'),
          a.pathname,
        );
    }
  };
  compare(
    new URL('./original/', import.meta.url),
    new URL('../', import.meta.url),
  );
});
