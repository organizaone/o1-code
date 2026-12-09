// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

const NUMERIC = /^(?:0|[1-9]\d*)$/;
const IDENTIFIER = /^(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)$/;
const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

/**
 * Parses a full version such as `1.2.3`, `1.2.3-beta.1` or `1.2.3+build.5`.
 * Build metadata is checked and dropped. Throws a TypeError for anything else.
 *
 * @param {string} version
 * @returns {{ major: number, minor: number, patch: number, prerelease: string[] }}
 */
export function parse(version) {
  const match = typeof version === 'string' ? VERSION.exec(version) : null;
  if (!match) throw new TypeError(`invalid version: ${version}`);
  const [, major, minor, patch, pre, build] = match;
  const prerelease = pre === undefined ? [] : pre.split('.');
  if (!prerelease.every((id) => IDENTIFIER.test(id))) {
    throw new TypeError(`invalid prerelease in version: ${version}`);
  }
  if (build !== undefined && !build.split('.').every((id) => id !== '')) {
    throw new TypeError(`invalid build metadata in version: ${version}`);
  }
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease,
  };
}

/** Whether a prerelease identifier is numeric (compared as a number). */
export function isNumericIdentifier(id) {
  return NUMERIC.test(id);
}

/**
 * Whether `version` satisfies `range`. The range syntax and its meaning are
 * specified in docs/RANGES.md.
 *
 * @param {string} version
 * @param {string} range
 * @returns {boolean}
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: the task implements it
export function satisfies(version, range) {
  throw new Error('not implemented');
}
