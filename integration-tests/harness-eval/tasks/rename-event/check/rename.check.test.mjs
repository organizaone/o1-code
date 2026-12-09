// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { dispatch } from '../src/events.js';
import { onSignup, SIGNUP_EVENT } from '../src/signup.js';

test('account.created is dispatched to its handler', async () => {
  assert.equal(
    await dispatch('account.created', { name: 'Ana' }),
    'welcome Ana',
  );
  assert.equal(SIGNUP_EVENT, 'account.created');
  assert.equal(await onSignup({ name: 'Rui' }), 'welcome Rui');
  assert.equal(await dispatch('order.paid', { id: 7 }), 'paid 7');
  await assert.rejects(dispatch('user.created', {}), /unknown event/);
});

test('the handler module was renamed', () => {
  assert.ok(
    existsSync(new URL('../src/handlers/accountCreated.js', import.meta.url)),
  );
  assert.ok(
    !existsSync(new URL('../src/handlers/userCreated.js', import.meta.url)),
  );
});

test('the old names are gone from src and test', () => {
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) visit(path);
      else
        assert.doesNotMatch(
          readFileSync(path, 'utf8'),
          /user\.created|userCreated/,
          path.pathname,
        );
    }
  };
  visit(new URL('../src/', import.meta.url));
  visit(new URL('../test/', import.meta.url));
});
