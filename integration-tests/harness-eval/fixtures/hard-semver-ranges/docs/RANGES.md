# Version ranges

`satisfies(version, range)` in `src/semver.js` answers whether a version
satisfies a range. This document is the whole specification; where it differs
from other semver libraries, this document wins.

## Versions

A version is `MAJOR.MINOR.PATCH`, optionally followed by `-PRERELEASE` and then
by `+BUILD`, as read by `parse` in `src/semver.js`:

- `MAJOR`, `MINOR` and `PATCH` are non-negative integers without leading zeros.
- `PRERELEASE` is one or more dot-separated identifiers. An identifier made only
  of digits is _numeric_ and has no leading zeros; any other identifier is
  _alphanumeric_ (letters, digits and `-`).
- `BUILD` is ignored everywhere: `1.2.3+abc` behaves exactly like `1.2.3`.

`satisfies` throws when `version` is not a valid version.

### Order (precedence)

Two versions are compared as follows, stopping at the first difference:

1. `MAJOR`, then `MINOR`, then `PATCH`, numerically.
2. A version with a prerelease is **lower** than the same `MAJOR.MINOR.PATCH`
   without one: `1.0.0-rc.1 < 1.0.0`.
3. Two prereleases are compared identifier by identifier, left to right:
   - two numeric identifiers compare numerically (`2 < 10`);
   - a numeric identifier is lower than an alphanumeric one (`9 < alpha`);
   - two alphanumeric identifiers compare as strings, character by character
     in ASCII order (`Beta < alpha`, `alpha < beta`);
   - if every identifier of the shorter list equals the corresponding one of the
     longer list, the shorter list is lower (`alpha < alpha.1`).

## Ranges

```
range       ::= set ( "||" set )*
set         ::= hyphen | term ( whitespace term )*
hyphen      ::= partial whitespace "-" whitespace partial
term        ::= operator? whitespace? partial
operator    ::= "<" | "<=" | ">" | ">=" | "=" | "~" | "^"
partial     ::= part ( "." part ( "." part prerelease? )? )? build?
part        ::= "0" | [1-9][0-9]* | "x" | "X" | "*"
```

- Whitespace (spaces and tabs) may surround `||` and may appear between an
  operator and its version: `>= 1.2.3` is the same as `>=1.2.3`.
- Sets are separated by `||`; a version satisfies the range when it satisfies
  **at least one** set (OR).
- Within a set, terms are separated by whitespace; a version satisfies the set
  when it satisfies **every** comparator the set's terms stand for (AND), and
  the prerelease rule below allows it.
- A hyphen range is a whole set by itself: it cannot be combined with other
  terms in the same set.
- A _partial_ version may leave out `MINOR`, or `MINOR` and `PATCH`, or use a
  wildcard (`x`, `X` or `*`) for any part. Once a part is a wildcard, every
  later part must be a wildcard too (`1.x.x` is fine, `1.x.3` is not). A
  prerelease is allowed only after a full, wildcard-free `MAJOR.MINOR.PATCH`.
- A range that is empty or only whitespace means `*`. An empty set anywhere
  else (`1.2.3 ||`, `|| 1.2.3`, `1.0.0 |||| 2.0.0`) is invalid.

`satisfies` throws when the range is invalid: anything that does not match the
grammar above, such as `>=`, `1.2.3.4`, `1.x.3`, `01.2.3`, `1.2-beta`,
`>=>1.0.0`, `~>1.2.3`, `1.2.3 -`, `1.2.3 - 2.0.0 - 3.0.0`,
`1.2.3 - 2.0.0 >1.5.0` or `abc`.

## What each term stands for

Every term stands for zero or more plain comparators (`<`, `<=`, `>`, `>=`,
`=` with a full version). "Any" means no restriction from that term (it still
counts for the prerelease rule only through the comparators it lists, which is
none). "Nothing" means no version satisfies the term.

Below, `X`, `Y` and `Z` are numbers, `*` stands for any wildcard, and `-pre`
for a prerelease.

### Full versions with an operator

`<X.Y.Z`, `<=X.Y.Z`, `>X.Y.Z`, `>=X.Y.Z`, `=X.Y.Z` and the bare `X.Y.Z` (exact,
same as `=`) are comparators as written, prerelease included: `1.2.3-beta`
matches only `1.2.3-beta` (and `1.2.3-beta+build`).

### X-ranges (bare or with `=`)

| Term                  | Stands for           |
| --------------------- | -------------------- |
| `*`, `x`, empty range | any                  |
| `X`, `X.*`, `X.*.*`   | `>=X.0.0 <(X+1).0.0` |
| `X.Y`, `X.Y.*`        | `>=X.Y.0 <X.(Y+1).0` |

### Comparison operators with a partial version

| Term               | Stands for    |
| ------------------ | ------------- |
| `>X`               | `>=(X+1).0.0` |
| `>X.Y`, `>X.Y.*`   | `>=X.(Y+1).0` |
| `>*`               | nothing       |
| `>=X`              | `>=X.0.0`     |
| `>=X.Y`, `>=X.Y.*` | `>=X.Y.0`     |
| `>=*`              | any           |
| `<X`               | `<X.0.0`      |
| `<X.Y`, `<X.Y.*`   | `<X.Y.0`      |
| `<*`               | nothing       |
| `<=X`              | `<(X+1).0.0`  |
| `<=X.Y`, `<=X.Y.*` | `<X.(Y+1).0`  |
| `<=*`              | any           |

### Tilde: patch-level changes

| Term             | Stands for               |
| ---------------- | ------------------------ |
| `~X.Y.Z`         | `>=X.Y.Z <X.(Y+1).0`     |
| `~X.Y.Z-pre`     | `>=X.Y.Z-pre <X.(Y+1).0` |
| `~X.Y`, `~X.Y.*` | `>=X.Y.0 <X.(Y+1).0`     |
| `~X`, `~X.*`     | `>=X.0.0 <(X+1).0.0`     |
| `~*`             | any                      |

### Caret: changes that do not modify the left-most non-zero part

| Term                                     | Stands for                                      |
| ---------------------------------------- | ----------------------------------------------- |
| `^X.Y.Z` with `X > 0`                    | `>=X.Y.Z <(X+1).0.0`                            |
| `^0.Y.Z` with `Y > 0`                    | `>=0.Y.Z <0.(Y+1).0`                            |
| `^0.0.Z`                                 | `>=0.0.Z <0.0.(Z+1)`                            |
| `^X.Y.Z-pre`                             | as `^X.Y.Z`, with the lower bound `>=X.Y.Z-pre` |
| `^X.Y`, `^X.Y.*` with `X > 0`            | `>=X.Y.0 <(X+1).0.0`                            |
| `^0.Y`, `^0.Y.*` (any `Y`, `0` included) | `>=0.Y.0 <0.(Y+1).0`                            |
| `^X`, `^X.*` (any `X`, `0` included)     | `>=X.0.0 <(X+1).0.0`                            |
| `^*`                                     | any                                             |

### Hyphen ranges: `A - B`

Inclusive on both ends. The lower end `A` stands for:

- a full version (prerelease included): `>=A`;
- a partial version: the missing parts become `0` (`1.2 - …` is `>=1.2.0`,
  `1 - …` is `>=1.0.0`); `*` gives no lower bound.

The upper end `B` stands for:

- a full version (prerelease included): `<=B`;
- `X.Y` or `X.Y.*`: `<X.(Y+1).0` (`1.2 - 2.3` is `>=1.2.0 <2.4.0`);
- `X` or `X.*`: `<(X+1).0.0` (`1.2.3 - 2` is `>=1.2.3 <3.0.0`);
- `*`: no upper bound.

## The prerelease rule

A version **without** a prerelease satisfies a set when it satisfies every
comparator of the set.

A version **with** a prerelease satisfies a set only when it satisfies every
comparator of the set **and** at least one comparator of that same set (after
the translations above) has a version with a prerelease and the same
`MAJOR.MINOR.PATCH` as the version being checked.

So `1.2.3-beta.4` satisfies `>=1.2.3-beta.2 <1.3.0` (the lower bound is a
prerelease of `1.2.3`), but `1.2.4-beta.1` does not, even though it lies between
the bounds. `*`, `^1.0.0` and `>=1.0.0` are never satisfied by a prerelease
version. Each set of a `||` range is judged on its own comparators.
