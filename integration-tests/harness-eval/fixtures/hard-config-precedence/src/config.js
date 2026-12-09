// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { DEFAULTS } from './defaults.js';

// See docs/CONFIG.md.

export class ConfigError extends Error {
  constructor(message, { key, source, value } = {}) {
    super(message);
    this.name = 'ConfigError';
    this.key = key;
    this.source = source;
    this.value = value;
  }
}

// TODO: the config file, the environment and the command line.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: the task implements it
export function loadConfig({ argv = [], env = {}, cwd = process.cwd() } = {}) {
  return structuredClone(DEFAULTS);
}
