// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const bin = fileURLToPath(new URL('../bin/wc.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'wc-check-'));
const file = join(dir, 'in.txt');
writeFileSync(file, 'one two\nthree\n');

const wc = (...args) =>
  spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });

test('no option prints every count', () => {
  const r = wc(file);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `2 3 14 ${file}\n`);
});

test('options pick counts, always in line, word, char order', () => {
  assert.equal(wc('--lines', file).stdout, `2 ${file}\n`);
  assert.equal(wc('-w', file).stdout, `3 ${file}\n`);
  assert.equal(wc('--chars', file).stdout, `14 ${file}\n`);
  assert.equal(wc('-c', '-l', file).stdout, `2 14 ${file}\n`);
  assert.equal(wc(file, '--words').stdout, `3 ${file}\n`);
});

test('an unknown option is an error', () => {
  const r = wc('--bytes', file);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown option: --bytes/);
  assert.equal(r.stdout, '');
});

test('a missing file is an error', () => {
  const r = wc(join(dir, 'nope.txt'));
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
});

test('the options are documented and tested', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const option of ['--lines', '--words', '--chars'])
    assert.ok(readme.includes(option), option);
  const tests = readFileSync(
    new URL('../test/wc.test.js', import.meta.url),
    'utf8',
  );
  assert.match(tests, /--words|-w/);
});
