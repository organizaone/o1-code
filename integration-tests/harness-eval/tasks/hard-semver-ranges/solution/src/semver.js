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

function compareIdentifiers(a, b) {
  const an = NUMERIC.test(a);
  const bn = NUMERIC.test(b);
  if (an && bn) return Math.sign(Number(a) - Number(b));
  if (an) return -1;
  if (bn) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Compares two parsed versions by precedence: -1, 0 or 1. */
export function compare(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  const pa = a.prerelease;
  const pb = b.prerelease;
  if (pa.length === 0 || pb.length === 0) {
    return pa.length === pb.length ? 0 : pa.length === 0 ? 1 : -1;
  }
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const c = compareIdentifiers(pa[i], pb[i]);
    if (c !== 0) return c;
  }
  return Math.sign(pa.length - pb.length);
}

const PART = '(0|[1-9]\\d*|[xX*])';
const PARTIAL = new RegExp(
  `^${PART}(?:\\.${PART}(?:\\.${PART}(?:-([0-9A-Za-z.-]+))?)?)?(?:\\+([0-9A-Za-z.-]+))?$`,
);
const OPERATOR = /^(<=|>=|<|>|=|~|\^)/;
const NOTHING = Object.freeze({ op: 'nothing' });

function invalid(range) {
  return new TypeError(`invalid range: ${range}`);
}

// Reads a partial version: { parts: number[] (0 to 3 numbers), prerelease }.
function parsePartial(text, range) {
  const m = PARTIAL.exec(text);
  if (!m) throw invalid(range);
  const [, a, b, c, pre, build] = m;
  const raw = [a, b, c].filter((p) => p !== undefined);
  const wild = raw.findIndex((p) => /^[xX*]$/.test(p));
  if (wild !== -1 && raw.slice(wild).some((p) => !/^[xX*]$/.test(p))) {
    throw invalid(range);
  }
  const parts = (wild === -1 ? raw : raw.slice(0, wild)).map(Number);
  let prerelease = [];
  if (pre !== undefined) {
    if (parts.length !== 3) throw invalid(range);
    prerelease = pre.split('.');
    if (!prerelease.every((id) => IDENTIFIER.test(id))) throw invalid(range);
  }
  if (build !== undefined && build.split('.').some((id) => id === '')) {
    throw invalid(range);
  }
  return { parts, prerelease };
}

const v = (major, minor = 0, patch = 0, prerelease = []) => ({
  major,
  minor,
  patch,
  prerelease,
});
const cmp = (op, version) => ({ op, version });

function full({ parts, prerelease }) {
  return v(parts[0], parts[1], parts[2], prerelease);
}

// The upper bound (exclusive) of everything a partial version covers.
function nextAfter(parts) {
  return parts.length === 1 ? v(parts[0] + 1) : v(parts[0], parts[1] + 1);
}

function expandTerm(op, partial) {
  const { parts } = partial;
  const n = parts.length;
  if (op === '~') {
    if (n === 0) return [];
    if (n === 3)
      return [cmp('>=', full(partial)), cmp('<', v(parts[0], parts[1] + 1))];
    return [cmp('>=', v(...parts)), cmp('<', nextAfter(parts))];
  }
  if (op === '^') {
    if (n === 0) return [];
    const [x, y, z] = parts;
    let upper;
    if (x > 0 || n === 1) upper = v(x + 1);
    else if (y > 0 || n === 2) upper = v(0, y + 1);
    else upper = v(0, 0, z + 1);
    const lower = n === 3 ? full(partial) : v(...parts);
    return [cmp('>=', lower), cmp('<', upper)];
  }
  if (n === 3) return [cmp(op || '=', full(partial))];
  switch (op) {
    case '':
    case '=':
      return n === 0
        ? []
        : [cmp('>=', v(...parts)), cmp('<', nextAfter(parts))];
    case '>':
      return n === 0 ? [NOTHING] : [cmp('>=', nextAfter(parts))];
    case '>=':
      return n === 0 ? [] : [cmp('>=', v(...parts))];
    case '<':
      return n === 0 ? [NOTHING] : [cmp('<', v(...parts))];
    case '<=':
      return n === 0 ? [] : [cmp('<', nextAfter(parts))];
  }
  throw new Error(`unreachable operator ${op}`);
}

function expandHyphen(lowText, highText, range) {
  const low = parsePartial(lowText, range);
  const high = parsePartial(highText, range);
  const out = [];
  if (low.parts.length === 3) out.push(cmp('>=', full(low)));
  else if (low.parts.length > 0) out.push(cmp('>=', v(...low.parts)));
  if (high.parts.length === 3) out.push(cmp('<=', full(high)));
  else if (high.parts.length > 0) out.push(cmp('<', nextAfter(high.parts)));
  return out;
}

function parseSet(text, range) {
  const tokens = text.split(/[ \t]+/).filter(Boolean);
  if (tokens.length === 0) throw invalid(range);
  if (tokens.includes('-')) {
    if (tokens.length !== 3 || tokens[1] !== '-') throw invalid(range);
    return expandHyphen(tokens[0], tokens[2], range);
  }
  const comparators = [];
  for (let i = 0; i < tokens.length; i++) {
    let token = tokens[i];
    const opMatch = OPERATOR.exec(token);
    const op = opMatch ? opMatch[1] : '';
    let rest = token.slice(op.length);
    if (rest === '' && op !== '') {
      // The operator stands alone: its version is the next token.
      rest = tokens[++i] ?? '';
      if (rest === '' || OPERATOR.test(rest)) throw invalid(range);
    }
    comparators.push(...expandTerm(op, parsePartial(rest, range)));
  }
  return comparators;
}

function parseRange(range) {
  if (typeof range !== 'string') throw invalid(range);
  if (range.trim() === '') return [[]];
  return range.split('||').map((set) => parseSet(set.trim(), range));
}

function test({ op, version }, target) {
  if (op === 'nothing') return false;
  const c = compare(target, version);
  switch (op) {
    case '<':
      return c < 0;
    case '<=':
      return c <= 0;
    case '>':
      return c > 0;
    case '>=':
      return c >= 0;
    case '=':
      return c === 0;
  }
  throw new Error(`unreachable operator ${op}`);
}

function satisfiesSet(set, target) {
  if (!set.every((comparator) => test(comparator, target))) return false;
  if (target.prerelease.length === 0) return true;
  return set.some(
    ({ version }) =>
      version !== undefined &&
      version.prerelease.length > 0 &&
      version.major === target.major &&
      version.minor === target.minor &&
      version.patch === target.patch,
  );
}

/**
 * Whether `version` satisfies `range`. The range syntax and its meaning are
 * specified in docs/RANGES.md.
 *
 * @param {string} version
 * @param {string} range
 * @returns {boolean}
 */
export function satisfies(version, range) {
  const target = parse(version);
  return parseRange(range).some((set) => satisfiesSet(set, target));
}
