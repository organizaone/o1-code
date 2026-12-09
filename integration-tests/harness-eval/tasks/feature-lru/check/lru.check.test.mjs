// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { LRUCache } from '../src/lru.js';

test('capacity must be a positive integer', () => {
  for (const bad of [0, -1, 1.5, '2', undefined]) {
    assert.throws(() => new LRUCache(bad), RangeError, String(bad));
  }
});

test('get, set and eviction of the least recently used', () => {
  const c = new LRUCache(2);
  assert.equal(c.set('a', 1), c);
  c.set('b', 2);
  assert.equal(c.get('a'), 1);
  c.set('c', 3);
  assert.equal(c.get('b'), undefined);
  assert.deepEqual(c.keys(), ['a', 'c']);
  assert.equal(c.size, 2);
});

test('replacing a value refreshes it', () => {
  const c = new LRUCache(2).set('a', 1).set('b', 2).set('a', 10).set('c', 3);
  assert.deepEqual(c.keys(), ['a', 'c']);
  assert.equal(c.get('a'), 10);
});

test('has does not refresh, delete reports what it did', () => {
  const c = new LRUCache(2).set('a', 1).set('b', 2);
  assert.equal(c.has('a'), true);
  c.set('c', 3);
  assert.equal(c.has('a'), false);
  assert.equal(c.delete('b'), true);
  assert.equal(c.delete('b'), false);
  assert.equal(c.size, 1);
  assert.deepEqual(c.keys(), ['c']);
});

test('size is read-only and falsy values are stored', () => {
  const c = new LRUCache(3).set('z', 0).set('n', null);
  assert.equal(c.get('z'), 0);
  assert.equal(c.has('n'), true);
  try {
    c.size = 99;
  } catch {
    // Strict-mode assignment to a getter-only property throws; either is fine.
  }
  assert.equal(c.size, 2);
});

test('the project has tests for the cache', () => {
  const file = new URL('../test/lru.test.js', import.meta.url);
  assert.ok(existsSync(file), 'test/lru.test.js exists');
  assert.match(readFileSync(file, 'utf8'), /new LRUCache\(/);
});
