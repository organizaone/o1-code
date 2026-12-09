// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { replay } from './ledger.js';

export function balanceReport(events) {
  return [...replay(events)]
    .map(([account, balance]) => ({ account, balance }))
    .sort((a, b) => a.account.localeCompare(b.account));
}
