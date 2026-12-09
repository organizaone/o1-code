# Unified diff output

`unifiedDiff(oldText, newText, { oldName, newName, context = 3 })` in
`src/diff.js` returns the same text that `diff -u` (GNU or BSD diff) prints
for two files holding `oldText` and `newText`, except that the two header lines
carry no timestamps. This document states every rule the output follows.

## Lines

- A text is split into lines at `\n`. Each line is compared together with
  whether it ends in a newline, so only the last line of a text can differ in
  that respect.
- The empty string has no lines. `"a\n"` has one line, `"a"` has one line
  without a final newline, `"a\n\n"` has two lines (the second one empty).
- Two lines are equal only when their text is equal **and** both end in a
  newline or both do not. So the last line `b` of `"a\nb"` and the last line
  `b` of `"a\nb\n"` are different lines.

## Edit script

The diff is a **minimal** edit script: the largest possible number of lines is
kept unchanged (a longest common subsequence of the two line lists; for
example Myers' algorithm). Every line of the old text not in it is deleted,
and every line of the new text not in it is inserted.

Between two kept lines, all deleted lines are listed first and then all
inserted lines.

## Output

If the texts have no differences (identical strings), the result is the empty
string `''`.

Otherwise the result is the header followed by one or more hunks. Every output
line, the last one included, ends in `\n`.

### Header

```
--- <oldName>
+++ <newName>
```

### Hunks

A hunk shows a group of changes with up to `context` unchanged lines before
the first change and after the last change of the group. `context` is a
non-negative integer (default `3`); anything else throws a `RangeError`.

Two changes go in the same hunk when the number of unchanged lines between them
is at most `2 * context`, that is, when their context lines would overlap or
touch. Otherwise they go in separate hunks, in order. With `context = 3`,
changes separated by 6 unchanged lines share one hunk that shows all 6;
changes separated by 7 unchanged lines get two hunks.

Each hunk starts with a header line:

```
@@ -<old range> +<new range> @@
```

Each range is `start,count`, where `count` is the number of lines of that
text the hunk covers (unchanged plus deleted for the old range, unchanged plus
inserted for the new range), and `start` is the 1-based number of the first
of those lines. Two exceptions:

- When `count` is 1, the range is only `start`, with no `,1`: `@@ -3 +3 @@`.
- When `count` is 0, `start` is the number of the line just before the place
  where lines are missing (the line after which the insertion or deletion
  happens), and the range is written `start,0`. For an empty text, that is
  `0,0`.

After the header come the hunk's lines, in order, each with a one-character
prefix:

- `' '` (a space) for an unchanged line,
- `'-'` for a line deleted from the old text,
- `'+'` for a line inserted from the new text.

### Missing newline at the end

When a line that appears in the output is the last line of its text and that
text does not end in `\n`, the line is followed by this line:

```
\ No newline at end of file
```

This applies to unchanged, deleted and inserted lines alike. An unchanged last
line that falls outside every hunk's context is not shown, and neither is the
marker.
