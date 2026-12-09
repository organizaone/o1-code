// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

const FILE_NAME = 'app.config.json';

const isSection = (v) =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function typeOf(value) {
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

// Every key of the schema: dotted path -> { path, type, envName }.
function schemaKeys(obj = DEFAULTS, prefix = [], out = new Map()) {
  for (const [name, value] of Object.entries(obj)) {
    const path = [...prefix, name];
    if (isSection(value)) {
      schemaKeys(value, path, out);
      continue;
    }
    const envName =
      'APP_' +
      path
        .map((seg) => seg.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase())
        .join('__');
    out.set(path.join('.'), { path, type: typeOf(value), envName });
  }
  return out;
}

const unknownKey = (key, source) =>
  new ConfigError(`unknown config key ${key} (from ${source})`, {
    key,
    source,
  });

const invalidValue = (key, source, value) =>
  new ConfigError(
    `invalid value ${JSON.stringify(value)} for ${key} (from ${source})`,
    { key, source, value },
  );

function coerce(raw, type, key, source) {
  switch (type) {
    case 'number':
      if (!/^-?\d+(\.\d+)?$/.test(raw)) throw invalidValue(key, source, raw);
      return Number(raw);
    case 'boolean':
      if (raw === 'true' || raw === '1') return true;
      if (raw === 'false' || raw === '0') return false;
      throw invalidValue(key, source, raw);
    case 'array':
      return raw
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== '');
    default:
      return raw;
  }
}

function setPath(config, path, value) {
  let node = config;
  for (const seg of path.slice(0, -1)) node = node[seg];
  node[path.at(-1)] = value;
}

function fromFile(cwd, keys, config) {
  const file = join(cwd, FILE_NAME);
  if (!existsSync(file)) return;
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw invalidValue(FILE_NAME, 'file', readFileSync(file, 'utf8'));
  }
  const visit = (obj, prefix) => {
    for (const [name, value] of Object.entries(obj)) {
      const dotted = [...prefix, name].join('.');
      const spec = keys.get(dotted);
      if (spec) {
        const ok =
          typeOf(value) === spec.type &&
          (spec.type !== 'array' || value.every((v) => typeof v === 'string'));
        if (!ok) throw invalidValue(dotted, 'file', value);
        setPath(config, spec.path, structuredClone(value));
      } else if (
        isSection(value) &&
        [...keys.keys()].some((k) => k.startsWith(`${dotted}.`))
      ) {
        visit(value, [...prefix, name]);
      } else {
        throw unknownKey(dotted, 'file');
      }
    }
  };
  if (!isSection(data)) throw invalidValue(FILE_NAME, 'file', data);
  visit(data, []);
}

function fromEnv(env, keys, config) {
  const byEnv = new Map([...keys.values()].map((spec) => [spec.envName, spec]));
  for (const [name, raw] of Object.entries(env)) {
    if (!name.startsWith('APP_') || raw === '' || raw === undefined) continue;
    const spec = byEnv.get(name);
    if (!spec) throw unknownKey(name, 'env');
    setPath(config, spec.path, coerce(raw, spec.type, name, 'env'));
  }
}

function fromArgv(argv, keys, config) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const body = arg.slice(2);
    const eq = body.indexOf('=');
    let key = eq === -1 ? body : body.slice(0, eq);
    let raw = eq === -1 ? undefined : body.slice(eq + 1);
    let negated = false;
    if (!keys.has(key) && key.startsWith('no-')) {
      key = key.slice(3);
      negated = true;
    }
    const spec = keys.get(key);
    if (!spec) throw unknownKey(key, 'argv');
    let value;
    if (negated) {
      if (spec.type !== 'boolean' || raw !== undefined)
        throw invalidValue(key, 'argv', arg);
      value = false;
    } else if (raw === undefined && spec.type === 'boolean') {
      value = true;
    } else {
      if (raw === undefined) {
        if (i + 1 >= argv.length) throw invalidValue(key, 'argv', undefined);
        raw = argv[(i += 1)];
      }
      value = coerce(raw, spec.type, key, 'argv');
    }
    setPath(config, spec.path, value);
  }
}

export function loadConfig({ argv = [], env = {}, cwd = process.cwd() } = {}) {
  const keys = schemaKeys();
  const config = structuredClone(DEFAULTS);
  fromFile(cwd, keys, config);
  fromEnv(env, keys, config);
  fromArgv(argv, keys, config);
  return config;
}
