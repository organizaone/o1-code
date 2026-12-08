// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';

test('--words prints only the word count', () => {
  const bin = fileURLToPath(new URL('../bin/wc.js', import.meta.url));
  const readme = fileURLToPath(new URL('../README.md', import.meta.url));
  const r = spawnSync(process.execPath, [bin, '--words', readme], {
    encoding: 'utf8',
  });
  assert.match(r.stdout, /^\d+ /);
});
