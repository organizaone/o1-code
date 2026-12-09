// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// Every setting the app has. The shape and the type of each value here are
// the schema: see docs/CONFIG.md.
export const DEFAULTS = {
  name: 'app',
  server: {
    host: 'localhost',
    port: 3000,
    tls: false,
  },
  log: {
    level: 'info',
    json: false,
  },
  cache: {
    enabled: true,
    ttlSeconds: 60,
  },
  features: ['search'],
};
