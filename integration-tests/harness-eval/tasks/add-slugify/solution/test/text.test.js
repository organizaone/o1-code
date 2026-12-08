// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capitalize, slugify } from '../src/text.js';

test('capitalize upper-cases the first character', () => {
  assert.equal(capitalize('hello'), 'Hello');
  assert.equal(capitalize(''), '');
});

test('slugify joins words with hyphens', () => {
  assert.equal(slugify('Rock & Roll!'), 'rock-roll');
});
