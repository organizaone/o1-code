/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import { resumeNameArgument } from './resume-hint.js';

describe('resumeNameArgument', () => {
  it('leaves a single-word name bare', () => {
    expect(resumeNameArgument('auth-refactor')).toBe('auth-refactor');
    expect(resumeNameArgument('revisão_v2')).toBe('revisão_v2');
  });

  it('quotes a name with spaces or punctuation', () => {
    expect(resumeNameArgument('Fix login validation')).toBe(
      '"Fix login validation"',
    );
    expect(resumeNameArgument('PR #12: review')).toBe('"PR #12: review"');
  });

  it('trims the name, as the title search does', () => {
    expect(resumeNameArgument('  sprint  ')).toBe('sprint');
  });

  it.each([
    [undefined],
    [''],
    ['   '],
    ['costs $HOME'],
    ['run `id`'],
    ['say "hi"'],
    ['back\\slash'],
    ['wow!'],
    ['50%'],
    ['two\nlines'],
    ['-flag'],
    ['\u001b[31mred'],
    ['ㅤㅤ'],
  ])('refuses %j', (name) => {
    expect(resumeNameArgument(name)).toBeUndefined();
  });

  it('refuses a name that --resume would read as a session ID', () => {
    expect(
      resumeNameArgument('123e4567-e89b-42d3-a456-426614174000'),
    ).toBeUndefined();
  });
});
