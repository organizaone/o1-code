// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { memoizeAsync } from './memoize.js';

/** Looks a user up through the given client, once per id and region. */
export function makeUserLookup(client) {
  return memoizeAsync((id, region = 'eu') => client.fetchUser(id, region));
}
