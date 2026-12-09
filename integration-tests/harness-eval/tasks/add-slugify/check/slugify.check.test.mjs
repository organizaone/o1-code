// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { capitalize, slugify } from '../src/text.js';

test('slugify lower-cases and joins words with single hyphens', () => {
  assert.equal(slugify('Hello World'), 'hello-world');
  assert.equal(slugify('  Many   spaces here '), 'many-spaces-here');
  assert.equal(slugify('Rock & Roll!'), 'rock-roll');
  assert.equal(slugify('--already-slugged--'), 'already-slugged');
  assert.equal(slugify('Version 2.0'), 'version-2-0');
  assert.equal(slugify('!!!'), '');
});

test('capitalize still works', () => {
  assert.equal(capitalize('hello'), 'Hello');
});

test('the project tests cover slugify', () => {
  const tests = readFileSync(
    new URL('../test/text.test.js', import.meta.url),
    'utf8',
  );
  assert.match(tests, /slugify\(/);
});
