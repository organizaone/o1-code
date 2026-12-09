# Harness eval

- Started: 2026-12-09T02:11:38.019Z
- Finished: 2026-12-09T02:19:31.365Z
- CLI: `dist/cli.js`
- Tasks: add-slugify, feature-lru, feature-wc-flags, fix-csv, fix-memoize, fix-money, fix-pagination, fix-range, read-config, refactor-extract-date, rename-event, rename-total; 3 repetition(s)
- Extra CLI arguments: `--max-session-turns 60`
- Estimated spend: $5.8074 (cap $8.4000)
- Concurrency: 3 runs at once
- The CLI reported no cache writes, so they are priced as plain input

## Variant: guided

Prompt profile: `guided`

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   36 |      100% |        180,806 |           1,740 |         156,293 |        $0.0821 |        3.7 |          19.6 |

Passes by task:

| Task                  | claude-sonnet-5-5 |
| --------------------- | ----------------: |
| add-slugify           |               3/3 |
| feature-lru           |               3/3 |
| feature-wc-flags      |               3/3 |
| fix-csv               |               3/3 |
| fix-memoize           |               3/3 |
| fix-money             |               3/3 |
| fix-pagination        |               3/3 |
| fix-range             |               3/3 |
| read-config           |               3/3 |
| refactor-extract-date |               3/3 |
| rename-event          |               3/3 |
| rename-total          |               3/3 |

## Variant: lean

Prompt profile: `lean`

| Model             | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |
| ----------------- | ---: | --------: | -------------: | --------------: | --------------: | -------------: | ---------: | ------------: |
| claude-sonnet-5-5 |   36 |      100% |        178,980 |           1,708 |         155,670 |        $0.0793 |        3.7 |          19.2 |

Passes by task:

| Task                  | claude-sonnet-5-5 |
| --------------------- | ----------------: |
| add-slugify           |               3/3 |
| feature-lru           |               3/3 |
| feature-wc-flags      |               3/3 |
| fix-csv               |               3/3 |
| fix-memoize           |               3/3 |
| fix-money             |               3/3 |
| fix-pagination        |               3/3 |
| fix-range             |               3/3 |
| read-config           |               3/3 |
| refactor-extract-date |               3/3 |
| rename-event          |               3/3 |
| rename-total          |               3/3 |
