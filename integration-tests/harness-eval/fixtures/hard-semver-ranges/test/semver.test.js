// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, satisfies } from '../src/semver.js';

test('parse reads full versions', () => {
  assert.deepEqual(parse('1.2.3-beta.1+build.7'), {
    major: 1,
    minor: 2,
    patch: 3,
    prerelease: ['beta', '1'],
  });
  assert.throws(() => parse('1.2'), TypeError);
});

test('exact versions', () => {
  assert.equal(satisfies('1.2.3', '1.2.3'), true);
  assert.equal(satisfies('1.2.4', '1.2.3'), false);
});

test('simple comparators', () => {
  assert.equal(satisfies('1.2.3', '>=1.2.0'), true);
  assert.equal(satisfies('1.1.9', '>=1.2.0'), false);
  assert.equal(satisfies('2.0.0', '<2.0.0'), false);
});

test('caret on a major version', () => {
  assert.equal(satisfies('1.9.0', '^1.2.3'), true);
  assert.equal(satisfies('2.0.0', '^1.2.3'), false);
});
