# Harness eval

- Started: 2026-12-09T02:11:38.018Z
- Finished: 2026-12-09T02:24:10.985Z
- CLI: `dist/cli.js`
- Tasks: add-slugify, feature-lru, feature-wc-flags, fix-csv, fix-memoize, fix-money, fix-pagination, fix-range, read-config, refactor-extract-date, rename-event, rename-total; 3 repetition(s)
- Extra CLI arguments: `--max-session-turns 60`
- Estimated spend: $3.6045 (cap $6.0000)
- Concurrency: 3 runs at once
- The CLI reported no cache writes, so they are priced as plain input

## Variant: baseline

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   36 |      100% |        177,836 |           1,702 |         152,956 |        $0.0821 |        3.7 |          18.5 |
| mimo-v2.6-pro     |   36 |      100% |        194,657 |           3,099 |         175,836 |        $0.0115 |        5.6 |          66.0 |
| claude-haiku-5-5  |   36 |      100% |        243,382 |           3,380 |         216,651 |        $0.0065 |        4.9 |          22.1 |

Passes by task:

| Task                  | claude-sonnet-5-5 | mimo-v2.6-pro | claude-haiku-5-5 |
| --------------------- | ----------------: | ------------: | ---------------: |
| add-slugify           |               3/3 |           3/3 |              3/3 |
| feature-lru           |               3/3 |           3/3 |              3/3 |
| feature-wc-flags      |               3/3 |           3/3 |              3/3 |
| fix-csv               |               3/3 |           3/3 |              3/3 |
| fix-memoize           |               3/3 |           3/3 |              3/3 |
| fix-money             |               3/3 |           3/3 |              3/3 |
| fix-pagination        |               3/3 |           3/3 |              3/3 |
| fix-range             |               3/3 |           3/3 |              3/3 |
| read-config           |               3/3 |           3/3 |              3/3 |
| refactor-extract-date |               3/3 |           3/3 |              3/3 |
| rename-event          |               3/3 |           3/3 |              3/3 |
| rename-total          |               3/3 |           3/3 |              3/3 |
