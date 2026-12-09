// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config.js';
import { DEFAULTS } from '../src/defaults.js';

const empty = () => mkdtempSync(join(tmpdir(), 'config-test-'));

test('with no sources the defaults come back', () => {
  assert.deepEqual(loadConfig({ argv: [], env: {}, cwd: empty() }), DEFAULTS);
});

test('a flag sets the port', () => {
  const config = loadConfig({
    argv: ['--server.port=8080'],
    env: {},
    cwd: empty(),
  });
  assert.equal(config.server.port, 8080);
});
