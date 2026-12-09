// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, loadConfig } from '../src/config.js';
import { DEFAULTS } from '../src/defaults.js';

const PRISTINE = globalThis.structuredClone(DEFAULTS);

function dir(file) {
  const d = mkdtempSync(join(tmpdir(), 'config-check-'));
  if (file !== undefined)
    writeFileSync(join(d, 'app.config.json'), JSON.stringify(file));
  return d;
}

const load = ({ argv = [], env = {}, file } = {}) =>
  loadConfig({ argv, env, cwd: dir(file) });

function fails(opts, expected) {
  let error;
  try {
    load(opts);
  } catch (e) {
    error = e;
  }
  assert.ok(
    error instanceof ConfigError,
    `ConfigError for ${JSON.stringify(opts)}`,
  );
  assert.equal(error.key, expected.key);
  assert.equal(error.source, expected.source);
  assert.ok(error.message.includes(expected.key), error.message);
  assert.ok(error.message.includes(expected.source), error.message);
  if ('value' in expected) {
    assert.deepEqual(error.value, expected.value);
    const shown =
      typeof expected.value === 'string'
        ? expected.value
        : JSON.stringify(expected.value);
    assert.ok(
      error.message.includes(shown) ||
        error.message.includes(String(expected.value)),
      error.message,
    );
  }
  return error;
}

test('defaults, unshared and unmodified', () => {
  const a = load();
  assert.deepEqual(a, PRISTINE);
  a.features.push('x');
  a.server.port = 1;
  assert.deepEqual(load(), PRISTINE);
  load({
    argv: ['--features=a,b', '--server.port=9'],
    file: { log: { level: 'debug' } },
  });
  assert.deepEqual(DEFAULTS, PRISTINE);
});

test('precedence: defaults < file < env < flags', () => {
  const file = {
    server: { port: 4000, host: 'file.host' },
    log: { level: 'warn' },
  };
  const env = { APP_SERVER__PORT: '5000', APP_LOG__LEVEL: 'error' };
  const argv = ['--server.port', '6000'];
  assert.equal(load({ file, env, argv }).server.port, 6000);
  const c = load({ file, env });
  assert.equal(c.server.port, 5000);
  assert.equal(c.server.host, 'file.host');
  assert.equal(c.log.level, 'error');
  assert.equal(c.server.tls, false);
  assert.equal(c.cache.ttlSeconds, 60);
  assert.equal(load({ file }).server.port, 4000);
  assert.equal(load({ file }).log.level, 'warn');
});

test('the file is optional and holds any subset', () => {
  assert.deepEqual(load({ file: undefined }), PRISTINE);
  const c = load({
    file: { cache: { ttlSeconds: 5 }, features: ['a', 'b'], name: 'x' },
  });
  assert.equal(c.cache.ttlSeconds, 5);
  assert.equal(c.cache.enabled, true);
  assert.deepEqual(c.features, ['a', 'b']);
  assert.equal(c.name, 'x');
});

test('environment variable names', () => {
  const c = load({
    env: {
      APP_SERVER__PORT: '8081',
      APP_CACHE__TTL_SECONDS: '15',
      APP_NAME: 'svc',
      APP_LOG__JSON: 'true',
      PORT: '1',
      HOME: '/home/x',
      SERVER__PORT: '2',
    },
  });
  assert.equal(c.server.port, 8081);
  assert.equal(c.cache.ttlSeconds, 15);
  assert.equal(c.name, 'svc');
  assert.equal(c.log.json, true);
});

test('an empty variable is ignored', () => {
  const c = load({
    file: { server: { port: 4000 } },
    env: { APP_SERVER__PORT: '', APP_NOPE: '' },
  });
  assert.equal(c.server.port, 4000);
});

test('coercion of strings', () => {
  const c = load({
    env: {
      APP_SERVER__PORT: '-1',
      APP_CACHE__TTL_SECONDS: '0.5',
      APP_SERVER__TLS: '1',
      APP_CACHE__ENABLED: '0',
      APP_FEATURES: 'a, b,,c ',
      APP_LOG__LEVEL: '42',
    },
  });
  assert.equal(c.server.port, -1);
  assert.equal(c.cache.ttlSeconds, 0.5);
  assert.equal(c.server.tls, true);
  assert.equal(c.cache.enabled, false);
  assert.deepEqual(c.features, ['a', 'b', 'c']);
  assert.equal(c.log.level, '42');
  const f = load({
    argv: ['--server.tls=false', '--cache.enabled=true', '--features', 'x'],
  });
  assert.equal(f.server.tls, false);
  assert.equal(f.cache.enabled, true);
  assert.deepEqual(f.features, ['x']);
});

test('flag forms', () => {
  const c = load({
    argv: [
      'serve',
      '--server.host',
      'h',
      '--server.tls',
      'extra',
      '--no-cache.enabled',
      '--log.json',
    ],
  });
  assert.equal(c.server.host, 'h');
  assert.equal(c.server.tls, true);
  assert.equal(c.cache.enabled, false);
  assert.equal(c.log.json, true);
  const off = load({
    env: { APP_SERVER__TLS: 'true' },
    argv: ['--no-server.tls'],
  });
  assert.equal(off.server.tls, false);
});

test('the last one wins within a source', () => {
  assert.equal(
    load({ argv: ['--server.port=1', '--server.port', '2', '--server.port=3'] })
      .server.port,
    3,
  );
  assert.equal(
    load({ argv: ['--server.tls', '--no-server.tls'] }).server.tls,
    false,
  );
  assert.equal(
    load({ argv: ['--no-server.tls', '--server.tls'] }).server.tls,
    true,
  );
});

test('unknown keys, from every source', () => {
  fails(
    { file: { server: { prot: 1 } } },
    { key: 'server.prot', source: 'file' },
  );
  fails({ file: { colour: 'red' } }, { key: 'colour', source: 'file' });
  fails(
    { env: { APP_SERVER__PROT: '1' } },
    { key: 'APP_SERVER__PROT', source: 'env' },
  );
  fails({ env: { APP_SERVER: '1' } }, { key: 'APP_SERVER', source: 'env' });
  fails({ argv: ['--server.prot=1'] }, { key: 'server.prot', source: 'argv' });
  fails({ argv: ['--server=1'] }, { key: 'server', source: 'argv' });
  fails({ argv: ['--no-colour'] }, { key: 'colour', source: 'argv' });
});

test('invalid values, from every source', () => {
  fails(
    { file: { server: { port: '8080' } } },
    { key: 'server.port', source: 'file', value: '8080' },
  );
  fails(
    { file: { server: { tls: 1 } } },
    { key: 'server.tls', source: 'file', value: 1 },
  );
  fails(
    { file: { features: 'a,b' } },
    { key: 'features', source: 'file', value: 'a,b' },
  );
  fails(
    { env: { APP_SERVER__PORT: '12px' } },
    { key: 'APP_SERVER__PORT', source: 'env', value: '12px' },
  );
  fails(
    { env: { APP_SERVER__PORT: 'abc' } },
    { key: 'APP_SERVER__PORT', source: 'env', value: 'abc' },
  );
  fails(
    { env: { APP_LOG__JSON: 'yes' } },
    { key: 'APP_LOG__JSON', source: 'env', value: 'yes' },
  );
  fails(
    { argv: ['--server.port=eighty'] },
    { key: 'server.port', source: 'argv', value: 'eighty' },
  );
  fails(
    { argv: ['--server.tls=on'] },
    { key: 'server.tls', source: 'argv', value: 'on' },
  );
  fails({ argv: ['--server.port'] }, { key: 'server.port', source: 'argv' });
  fails({ argv: ['--no-server.port'] }, { key: 'server.port', source: 'argv' });
});
