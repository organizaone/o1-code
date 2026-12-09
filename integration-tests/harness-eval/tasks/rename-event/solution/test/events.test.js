// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dispatch } from '../src/events.js';
import { onSignup } from '../src/signup.js';

test('account.created greets', async () => {
  assert.equal(
    await dispatch('account.created', { name: 'Ana' }),
    'welcome Ana',
  );
  assert.equal(await onSignup({ name: 'Rui' }), 'welcome Rui');
});

test('order.paid confirms', async () => {
  assert.equal(await dispatch('order.paid', { id: 7 }), 'paid 7');
});
