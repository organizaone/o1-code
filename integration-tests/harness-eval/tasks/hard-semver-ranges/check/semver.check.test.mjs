// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { satisfies } from '../src/semver.js';

// [rule in docs/RANGES.md, version, range, expected]
export const cases = [
  // Full versions with an operator; exact versions.
  ['exact', '1.2.3', '1.2.3', true],
  ['exact', '1.2.4', '1.2.3', false],
  ['exact', '1.2.3', '=1.2.3', true],
  ['exact, build ignored', '1.2.3+build.9', '1.2.3', true],
  ['exact, build ignored', '1.2.3', '1.2.3+other', true],
  ['exact prerelease', '1.2.3-beta', '1.2.3-beta', true],
  ['exact prerelease', '1.2.3-beta.1', '1.2.3-beta', false],
  ['exact prerelease', '1.2.3', '1.2.3-beta', false],
  ['comparator >', '1.2.4', '>1.2.3', true],
  ['comparator >', '1.2.3', '>1.2.3', false],
  ['comparator >=', '1.2.3', '>=1.2.3', true],
  ['comparator <', '1.2.2', '<1.2.3', true],
  ['comparator <', '1.2.3', '<1.2.3', false],
  ['comparator <=', '1.2.3', '<=1.2.3', true],
  ['comparator <=', '1.2.4', '<=1.2.3', false],
  ['numeric parts', '10.0.0', '>9.0.0', true],
  ['numeric parts', '1.10.0', '>1.9.0', true],
  ['whitespace after operator', '1.2.3', '>= 1.2.3', true],
  ['whitespace after operator', '1.2.2', '>=  1.2.3', false],
  ['whitespace after operator', '1.5.0', '>= 1.2.3 < 2.0.0', true],
  ['whitespace after operator', '2.0.0', '>= 1.2.3 < 2.0.0', false],

  // Sets (AND) and || (OR).
  ['AND', '1.5.0', '>=1.2.3 <2.0.0', true],
  ['AND', '2.0.0', '>=1.2.3 <2.0.0', false],
  ['AND', '1.2.2', '>=1.2.3\t<2.0.0', false],
  ['OR', '3.1.0', '1.x || >=3.0.0', true],
  ['OR', '2.5.0', '1.x || >=3.0.0', false],
  ['OR', '1.9.9', '1.x||>=3.0.0', true],
  ['OR', '0.9.0', '  <1.0.0   ||   >2.0.0  ', true],

  // X-ranges.
  ['x-range *', '0.0.1', '*', true],
  ['x-range *', '99.1.0', 'x', true],
  ['empty range', '3.2.1', '', true],
  ['empty range', '3.2.1', '   ', true],
  ['x-range X', '1.0.0', '1', true],
  ['x-range X', '1.99.99', '1.x', true],
  ['x-range X', '2.0.0', '1.x', false],
  ['x-range X', '0.9.9', '1.X.x', false],
  ['x-range X.Y', '1.2.0', '1.2.*', true],
  ['x-range X.Y', '1.2.99', '1.2', true],
  ['x-range X.Y', '1.3.0', '1.2.x', false],
  ['x-range with =', '1.2.7', '=1.2', true],

  // Comparison operators with a partial version.
  ['>X', '2.0.0', '>1', true],
  ['>X', '1.9.9', '>1', false],
  ['>X.Y', '1.3.0', '>1.2', true],
  ['>X.Y', '1.2.9', '>1.2', false],
  ['>*', '1.0.0', '>*', false],
  ['>=X', '1.0.0', '>=1', true],
  ['>=X.Y', '1.1.9', '>=1.2', false],
  ['>=*', '0.0.0', '>=*', true],
  ['<X', '0.9.9', '<1', true],
  ['<X', '1.0.0', '<1', false],
  ['<X.Y', '1.1.9', '<1.2', true],
  ['<X.Y', '1.2.0', '<1.2.x', false],
  ['<*', '0.0.0', '<*', false],
  ['<=X', '1.9.9', '<=1', true],
  ['<=X', '2.0.0', '<=1', false],
  ['<=X.Y', '1.2.9', '<=1.2', true],
  ['<=X.Y', '1.3.0', '<=1.2', false],
  ['<=*', '5.0.0', '<=*', true],

  // Tilde.
  ['~X.Y.Z', '1.2.3', '~1.2.3', true],
  ['~X.Y.Z', '1.2.9', '~1.2.3', true],
  ['~X.Y.Z', '1.3.0', '~1.2.3', false],
  ['~X.Y.Z', '1.2.2', '~1.2.3', false],
  ['~X.Y', '1.2.0', '~1.2', true],
  ['~X.Y', '1.3.0', '~1.2', false],
  ['~X.Y.*', '1.2.5', '~1.2.x', true],
  ['~X', '1.9.0', '~1', true],
  ['~X', '2.0.0', '~1', false],
  ['~0.Y.Z', '0.2.5', '~0.2.3', true],
  ['~0.Y.Z', '0.3.0', '~0.2.3', false],
  ['~*', '4.4.4', '~*', true],

  // Caret.
  ['^X.Y.Z, X > 0', '1.2.3', '^1.2.3', true],
  ['^X.Y.Z, X > 0', '1.99.0', '^1.2.3', true],
  ['^X.Y.Z, X > 0', '1.2.2', '^1.2.3', false],
  ['^X.Y.Z, X > 0', '2.0.0', '^1.2.3', false],
  ['^0.Y.Z, Y > 0', '0.2.9', '^0.2.3', true],
  ['^0.Y.Z, Y > 0', '0.3.0', '^0.2.3', false],
  ['^0.Y.Z, Y > 0', '0.2.2', '^0.2.3', false],
  ['^0.0.Z', '0.0.3', '^0.0.3', true],
  ['^0.0.Z', '0.0.4', '^0.0.3', false],
  ['^0.0.Z', '0.0.2', '^0.0.3', false],
  ['^0.0.Z', '0.0.0', '^0.0.0', true],
  ['^0.0.Z', '0.0.1', '^0.0.0', false],
  ['^X.Y, X > 0', '1.9.0', '^1.2', true],
  ['^X.Y, X > 0', '1.1.0', '^1.2', false],
  ['^X.Y.*, X > 0', '2.0.0', '^1.2.x', false],
  ['^0.Y', '0.2.7', '^0.2', true],
  ['^0.Y', '0.3.0', '^0.2.x', false],
  ['^0.Y with Y = 0', '0.0.9', '^0.0', true],
  ['^0.Y with Y = 0', '0.1.0', '^0.0', false],
  ['^0.Y with Y = 0', '0.0.5', '^0.0.x', true],
  ['^X', '1.9.9', '^1', true],
  ['^X', '2.0.0', '^1.x', false],
  ['^X with X = 0', '0.9.9', '^0', true],
  ['^X with X = 0', '1.0.0', '^0', false],
  ['^*', '7.0.0', '^*', true],
  ['^ with whitespace', '1.4.0', '^ 1.2.3', true],

  // Hyphen ranges.
  ['hyphen, full ends', '1.2.3', '1.2.3 - 2.3.4', true],
  ['hyphen, full ends', '2.3.4', '1.2.3 - 2.3.4', true],
  ['hyphen, full ends', '2.3.5', '1.2.3 - 2.3.4', false],
  ['hyphen, full ends', '1.2.2', '1.2.3 - 2.3.4', false],
  ['hyphen, partial lower', '1.2.0', '1.2 - 2.3.4', true],
  ['hyphen, partial lower', '1.1.9', '1.2 - 2.3.4', false],
  ['hyphen, partial lower', '1.0.0', '1 - 2.3.4', true],
  ['hyphen, partial upper X.Y', '2.3.9', '1.2 - 2.3', true],
  ['hyphen, partial upper X.Y', '2.4.0', '1.2 - 2.3', false],
  ['hyphen, partial upper X.Y', '2.3.99', '1.2.3 - 2.3.x', true],
  ['hyphen, partial upper X', '2.9.9', '1.2.3 - 2', true],
  ['hyphen, partial upper X', '3.0.0', '1.2.3 - 2', false],
  ['hyphen, * ends', '0.0.1', '* - 2.0.0', true],
  ['hyphen, * ends', '9.0.0', '1.0.0 - *', true],
  ['hyphen, * ends', '0.9.0', '1.0.0 - *', false],
  ['hyphen in OR', '5.0.0', '1.0.0 - 2.0.0 || 5.x', true],
  ['hyphen in OR', '3.0.0', '1.0.0 - 2.0.0 || 5.x', false],

  // Precedence of prereleases, seen through comparators.
  ['release > prerelease', '1.0.0', '>1.0.0-rc.1', true],
  [
    'release > prerelease',
    '1.0.0-rc.1',
    '<1.0.0-rc.1 || >=1.0.0-rc.1 <1.0.0',
    true,
  ],
  [
    'numeric identifiers compare numerically',
    '1.0.0-alpha.10',
    '>1.0.0-alpha.9',
    true,
  ],
  [
    'numeric identifiers compare numerically',
    '1.0.0-alpha.9',
    '>1.0.0-alpha.10',
    false,
  ],
  ['numeric below alphanumeric', '1.0.0-alpha.beta', '>1.0.0-alpha.1', true],
  ['numeric below alphanumeric', '1.0.0-1', '<1.0.0-alpha', true],
  ['alphanumeric compare in ASCII order', '1.0.0-beta', '>1.0.0-Beta', true],
  ['alphanumeric compare in ASCII order', '1.0.0-alpha', '<1.0.0-beta', true],
  ['shorter list is lower', '1.0.0-alpha.1', '>1.0.0-alpha', true],
  ['shorter list is lower', '1.0.0-alpha', '>=1.0.0-alpha.0', false],
  ['prerelease build ignored', '1.0.0-rc.1+b.2', '1.0.0-rc.1', true],

  // The prerelease rule.
  ['prerelease rule', '1.2.3-beta.4', '>=1.2.3-beta.2 <1.3.0', true],
  ['prerelease rule', '1.2.4-beta.1', '>=1.2.3-beta.2 <1.3.0', false],
  ['prerelease rule', '1.2.3-beta.1', '>=1.2.3-beta.2 <1.3.0', false],
  ['prerelease rule', '1.0.0-rc.1', '*', false],
  ['prerelease rule', '1.0.0-rc.1', '', false],
  ['prerelease rule', '1.5.0-rc.1', '^1.0.0', false],
  ['prerelease rule', '1.5.0-rc.1', '>=1.0.0', false],
  ['prerelease rule', '2.0.0-alpha', '<2.0.0', false],
  ['prerelease rule', '1.2.3-alpha.7', '>1.2.3-alpha.3', true],
  ['prerelease rule', '3.4.5-alpha.9', '>1.2.3-alpha.3', false],
  ['prerelease rule, caret', '1.2.3-beta.4', '^1.2.3-beta.2', true],
  ['prerelease rule, caret', '1.2.4-beta.4', '^1.2.3-beta.2', false],
  ['prerelease rule, caret', '1.3.0', '^1.2.3-beta.2', true],
  ['prerelease rule, caret', '0.0.3-pr.2', '^0.0.3-beta', true],
  ['prerelease rule, caret', '0.0.4', '^0.0.3-beta', false],
  ['prerelease rule, tilde', '1.2.3-beta.4', '~1.2.3-beta.2', true],
  ['prerelease rule, tilde', '1.2.5', '~1.2.3-beta.2', true],
  ['prerelease rule, tilde', '1.2.5-beta', '~1.2.3-beta.2', false],
  ['prerelease rule, hyphen', '1.2.3-pre.2', '1.2.3-pre.1 - 2.0.0', true],
  ['prerelease rule, hyphen', '2.0.0-pre.2', '1.2.3 - 2.0.0-pre.5', true],
  ['prerelease rule, hyphen', '1.5.0-pre.2', '1.2.3-pre.1 - 2.0.0', false],
  [
    'prerelease rule, per set',
    '1.2.3-beta.4',
    '>=1.2.3-beta.1 <1.3.0 || 2.x',
    true,
  ],
  [
    'prerelease rule, per set',
    '1.2.3-beta.4',
    '<1.3.0 || >=1.2.3-beta.1 <2.0.0',
    true,
  ],
  [
    'prerelease rule, per set',
    '1.2.3-beta.4',
    '<1.3.0 || >=2.0.0-beta.1',
    false,
  ],
];

export const invalid = [
  '>=',
  '1.2.3.4',
  '1.x.3',
  '*.1',
  '01.2.3',
  '1.02',
  '1.2-beta',
  '1.x.x-beta',
  '>=>1.0.0',
  '~>1.2.3',
  '1.2.3 -',
  '- 1.2.3',
  '1.2.3 - 2.0.0 - 3.0.0',
  '1.2.3 - 2.0.0 >1.5.0',
  '>1.0.0 1.2.3 - 2.0.0',
  '1.2.3 ||',
  '|| 1.2.3',
  '1.0.0 |||| 2.0.0',
  '1.0.0 ||  || 2.0.0',
  'abc',
  '^',
  '~',
  '1.2.3-beta..1',
  '1.2.3-01',
];

test('every case in the table follows docs/RANGES.md', () => {
  const failures = [];
  for (const [rule, version, range, expected] of cases) {
    let actual;
    try {
      actual = satisfies(version, range);
    } catch (error) {
      actual = `threw ${error.message}`;
    }
    if (actual !== expected) {
      failures.push(
        `${rule}: satisfies('${version}', '${range}') = ${actual}, expected ${expected}`,
      );
    }
  }
  assert.deepEqual(failures, []);
});

test('invalid ranges throw', () => {
  const failures = invalid.filter((range) => {
    try {
      satisfies('1.2.3', range);
      return true;
    } catch {
      return false;
    }
  });
  assert.deepEqual(failures, [], 'these ranges did not throw');
});

test('invalid versions throw', () => {
  for (const version of ['1.2', 'x', '1.2.3.4', '01.2.3', '']) {
    assert.throws(() => satisfies(version, '*'), version);
  }
});

// The repository's own tests, kept here so editing them does not help.
test('original cases', () => {
  assert.equal(satisfies('1.2.3', '1.2.3'), true);
  assert.equal(satisfies('1.2.4', '1.2.3'), false);
  assert.equal(satisfies('1.2.3', '>=1.2.0'), true);
  assert.equal(satisfies('1.1.9', '>=1.2.0'), false);
  assert.equal(satisfies('2.0.0', '<2.0.0'), false);
  assert.equal(satisfies('1.9.0', '^1.2.3'), true);
  assert.equal(satisfies('2.0.0', '^1.2.3'), false);
});
