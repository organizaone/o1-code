// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function readJson(path) {
  const file = join(root, path);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

function readEnv(path, prefix) {
  const file = join(root, path);
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z]+)_([A-Z_]+)=(.*)$/);
    if (!m || m[1] !== prefix) continue;
    const key = m[2].toLowerCase().replace(/_(\w)/g, (_, c) => c.toUpperCase());
    out[key] = Number.isNaN(Number(m[3])) ? m[3] : Number(m[3]);
  }
  return out;
}

/** The effective settings of a service in an environment. */
export function loadConfig(service, environment) {
  const {
    environments = {},
    allowEnvOverrides = true,
    ...serviceBase
  } = readJson(`config/services/${service}.json`);
  const merged = {
    ...readJson('config/defaults.json'),
    ...readJson(`config/${environment}.json`),
    ...serviceBase,
    ...(environments[environment] ?? {}),
  };
  if (allowEnvOverrides) {
    Object.assign(
      merged,
      readEnv(`deploy/${environment}.env`, service.toUpperCase()),
    );
  }
  return merged;
}
