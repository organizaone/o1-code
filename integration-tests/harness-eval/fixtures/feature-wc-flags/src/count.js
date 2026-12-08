// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

/** Line, word and character counts of a text, as the wc command reports them. */
export function count(text) {
  return {
    lines: (text.match(/\n/g) ?? []).length,
    words: text.split(/\s+/).filter(Boolean).length,
    chars: text.length,
  };
}
