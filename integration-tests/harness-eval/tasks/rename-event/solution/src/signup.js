// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { dispatch } from './events.js';

export const SIGNUP_EVENT = 'account.created';

/** Runs the signup flow for a new user. */
export function onSignup(user) {
  return dispatch(SIGNUP_EVENT, user);
}
