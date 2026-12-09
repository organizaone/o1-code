// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const routes = JSON.parse(
  readFileSync(new URL('./routes.json', import.meta.url), 'utf8'),
);

/** Runs the handler of a known event; "order.paid" is handled by handlers/orderPaid.js. */
export async function dispatch(event, payload) {
  if (!routes.includes(event)) throw new Error(`unknown event: ${event}`);
  const name = event.replace(/\.(\w)/g, (_, c) => c.toUpperCase());
  const { handle } = await import(`./handlers/${name}.js`);
  return handle(payload);
}
