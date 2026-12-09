// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import process from 'node:process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');

function node(args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_OPTIONS;
  return spawnSync(process.execPath, args, {
    cwd: root,
    env,
    encoding: 'utf8',
  });
}

const LIST = [
  'SKU     Product          Stock',
  '------  ---------------  -----',
  'BLT-08  Bolt M8          12000',
  'NUT-08  Nut M8             950',
  'WSH-08  Washer M8            0',
  'DRL-10  Drill bit 10 mm     14',
  'SAW-01  Hand saw             3',
  '',
].join('\n');

const REPORT = [
  'SKU     Product          Stock      Price         Value',
  '------  ---------------  -----  ---------  ------------',
  'BLT-08  Bolt M8          12000   0.12 EUR  1,440.00 EUR',
  'NUT-08  Nut M8             950   0.05 EUR     47.50 EUR',
  'DRL-10  Drill bit 10 mm     14   6.49 EUR     90.86 EUR',
  'SAW-01  Hand saw             3  24.99 EUR     74.97 EUR',
  '',
  'Total value: 1,653.33 EUR',
  'Out of stock: 1 product',
  '',
].join('\n');

test('node src/cli.js report prints the report', () => {
  const r = node(['src/cli.js', 'report']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, REPORT);
});

test('node src/cli.js list prints the list', () => {
  const r = node(['src/cli.js', 'list']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, LIST);
});

test('an unknown command still prints the usage', () => {
  const r = node(['src/cli.js', 'nope']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage/);
});

function importInOrder(files) {
  const code = files
    .map((f) => `await import(${JSON.stringify(pathToFileURL(f).href)});`)
    .join('\n');
  return node(['--input-type=module', '-e', code]);
}

function modules(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return modules(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

test('catalog.js and columns.js load in either order', () => {
  const pair = ['catalog.js', 'columns.js']
    .map((f) => join(src, f))
    .filter((f) => existsSync(f));
  for (const order of [pair, [...pair].reverse()]) {
    const r = importInOrder(order);
    assert.equal(
      r.status,
      0,
      `${order.map((f) => relative(root, f)).join(' then ')}\n${r.stderr}`,
    );
  }
});

test('every module loads on its own, first', () => {
  for (const file of modules(src)) {
    if (file === join(src, 'cli.js')) continue;
    const r = importInOrder([file]);
    assert.equal(r.status, 0, `${relative(root, file)}\n${r.stderr}`);
  }
});

test('the command modules load in either order', () => {
  const commands = ['list.js', 'report.js'].map((f) =>
    join(src, 'commands', f),
  );
  for (const order of [commands, [...commands].reverse()]) {
    const r = importInOrder(order);
    assert.equal(
      r.status,
      0,
      `${order.map((f) => relative(root, f)).join(' then ')}\n${r.stderr}`,
    );
  }
});
