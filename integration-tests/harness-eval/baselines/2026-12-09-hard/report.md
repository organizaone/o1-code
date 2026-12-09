# Harness eval

- Started: 2026-12-09T05:33:07.879Z
- Finished: 2026-12-09T06:24:13.310Z
- CLI: `dist/cli.js`
- Tasks: add-slugify, feature-lru, feature-wc-flags, fix-csv, fix-memoize, fix-money, fix-pagination, fix-range, hard-cache-leak, hard-config-precedence, hard-import-cycle, hard-invoice-currency, hard-ledger-order, hard-queue-race, hard-round-half-even, hard-semver-ranges, hard-unified-diff, read-config, refactor-extract-date, rename-event, rename-total; 3 repetition(s)
- Extra CLI arguments: `--max-session-turns 60`
- Estimated spend: $7.7970 (cap $15.0000)
- 21 run(s) ended without a result message: they count in the pass rate and time, not in the token, cost and turn means; under a cap each is charged as the dearest run of its model
- Concurrency: 6 runs at once
- The CLI reported no cache writes, so they are priced as plain input

## Variant: baseline

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   63 |       92% |        197,622 |           2,606 |         171,291 |        $0.0958 |        3.9 |          25.9 |
| mimo-v2.6-pro     |   63 |       94% |        196,730 |           3,581 |         176,866 |        $0.0124 |        5.5 |         234.3 |
| claude-haiku-5-5  |   63 |       94% |        325,773 |           8,554 |         292,685 |        $0.0105 |        5.8 |          43.9 |

Passes by task:

| Task                   | claude-sonnet-5-5 | mimo-v2.6-pro | claude-haiku-5-5 |
| ---------------------- | ----------------: | ------------: | ---------------: |
| add-slugify            |               3/3 |           3/3 |              3/3 |
| feature-lru            |               3/3 |           3/3 |              3/3 |
| feature-wc-flags       |               3/3 |           3/3 |              3/3 |
| fix-csv                |               3/3 |           3/3 |              3/3 |
| fix-memoize            |               3/3 |           3/3 |              3/3 |
| fix-money              |               3/3 |           3/3 |              3/3 |
| fix-pagination         |               3/3 |           3/3 |              3/3 |
| fix-range              |               3/3 |           3/3 |              3/3 |
| hard-cache-leak        |               0/3 |           3/3 |              0/3 |
| hard-config-precedence |               3/3 |           1/3 |              2/3 |
| hard-import-cycle      |               3/3 |           3/3 |              3/3 |
| hard-invoice-currency  |               3/3 |           3/3 |              3/3 |
| hard-ledger-order      |               3/3 |           3/3 |              3/3 |
| hard-queue-race        |               3/3 |           2/3 |              3/3 |
| hard-round-half-even   |               3/3 |           3/3 |              3/3 |
| hard-semver-ranges     |               1/3 |           3/3 |              3/3 |
| hard-unified-diff      |               3/3 |           2/3 |              3/3 |
| read-config            |               3/3 |           3/3 |              3/3 |
| refactor-extract-date  |               3/3 |           3/3 |              3/3 |
| rename-event           |               3/3 |           3/3 |              3/3 |
| rename-total           |               3/3 |           3/3 |              3/3 |
