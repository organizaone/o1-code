// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

test('search in production', () => {
  assert.deepEqual(loadConfig('search', 'production'), {
    retries: 6,
    timeoutMs: 800,
  });
});
