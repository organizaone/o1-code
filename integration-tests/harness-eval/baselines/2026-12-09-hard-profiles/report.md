# Harness eval

- Started: 2026-12-09T05:11:56.620Z
- Finished: 2026-12-09T05:29:32.047Z
- CLI: `dist/cli.js`
- Tasks: add-slugify, feature-lru, feature-wc-flags, fix-csv, fix-memoize, fix-money, fix-pagination, fix-range, hard-cache-leak, hard-config-precedence, hard-import-cycle, hard-invoice-currency, hard-ledger-order, hard-queue-race, hard-round-half-even, hard-semver-ranges, hard-unified-diff, read-config, refactor-extract-date, rename-event, rename-total; 3 repetition(s)
- Extra CLI arguments: `--max-session-turns 60`
- Estimated spend: $12.4532 (cap $18.0000)
- Concurrency: 3 runs at once
- The CLI reported no cache writes, so they are priced as plain input

## Variant: guided

Prompt profile: `guided`

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   63 |       94% |        205,252 |           2,696 |         177,662 |        $0.0999 |        4.1 |          27.2 |

Passes by task:

| Task                   | claude-sonnet-5-5 |
| ---------------------- | ----------------: |
| add-slugify            |               3/3 |
| feature-lru            |               3/3 |
| feature-wc-flags       |               3/3 |
| fix-csv                |               3/3 |
| fix-memoize            |               3/3 |
| fix-money              |               3/3 |
| fix-pagination         |               3/3 |
| fix-range              |               3/3 |
| hard-cache-leak        |               0/3 |
| hard-config-precedence |               3/3 |
| hard-import-cycle      |               3/3 |
| hard-invoice-currency  |               3/3 |
| hard-ledger-order      |               3/3 |
| hard-queue-race        |               3/3 |
| hard-round-half-even   |               3/3 |
| hard-semver-ranges     |               2/3 |
| hard-unified-diff      |               3/3 |
| read-config            |               3/3 |
| refactor-extract-date  |               3/3 |
| rename-event           |               3/3 |
| rename-total           |               3/3 |

## Variant: lean

Prompt profile: `lean`

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   63 |       94% |        211,394 |           2,738 |         185,477 |        $0.0978 |        4.2 |          27.7 |

Passes by task:

| Task                   | claude-sonnet-5-5 |
| ---------------------- | ----------------: |
| add-slugify            |               3/3 |
| feature-lru            |               3/3 |
| feature-wc-flags       |               3/3 |
| fix-csv                |               3/3 |
| fix-memoize            |               3/3 |
| fix-money              |               3/3 |
| fix-pagination         |               3/3 |
| fix-range              |               3/3 |
| hard-cache-leak        |               0/3 |
| hard-config-precedence |               3/3 |
| hard-import-cycle      |               3/3 |
| hard-invoice-currency  |               3/3 |
| hard-ledger-order      |               3/3 |
| hard-queue-race        |               3/3 |
| hard-round-half-even   |               3/3 |
| hard-semver-ranges     |               2/3 |
| hard-unified-diff      |               3/3 |
| read-config            |               3/3 |
| refactor-extract-date  |               3/3 |
| rename-event           |               3/3 |
| rename-total           |               3/3 |
