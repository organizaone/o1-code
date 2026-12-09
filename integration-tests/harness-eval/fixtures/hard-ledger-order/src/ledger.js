// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { compareTimestamps } from './time.js';

// See docs/events.md.

export class InsufficientFundsError extends Error {
  constructor(event, balance) {
    super(
      `insufficient funds in ${event.account} for ${event.id}: ` +
        `balance ${balance}, needs ${event.amount}`,
    );
    this.name = 'InsufficientFundsError';
    this.event = event;
  }
}

export function sortEvents(events) {
  return [...events].sort((a, b) => compareTimestamps(a.at, b.at));
}

function debit(balances, event) {
  const balance = balances.get(event.account) ?? 0;
  if (balance < event.amount) throw new InsufficientFundsError(event, balance);
  balances.set(event.account, balance - event.amount);
}

function credit(balances, account, amount) {
  balances.set(account, (balances.get(account) ?? 0) + amount);
}

export function replay(events) {
  const balances = new Map();
  for (const event of sortEvents(events)) {
    switch (event.type) {
      case 'deposit':
        credit(balances, event.account, event.amount);
        break;
      case 'withdrawal':
        debit(balances, event);
        break;
      case 'transfer':
        debit(balances, event);
        credit(balances, event.to, event.amount);
        break;
      default:
        throw new Error(`unknown event type ${event.type} in ${event.id}`);
    }
  }
  return balances;
}
