# Prompt profiles, 2026-12-09

`profile:guided` against `profile:lean` on claude-sonnet-5-5: the 12 tasks, 3 repetitions each,
through the OrganizaOne gateway. `report.md` and `results.json` are the runner's output with local
paths removed.

- CLI: 0.38.1 at the head of `feat/harness-prompt`, `--max-session-turns 60`.
- The first 6 runs went one at a time; the rest ran with `--concurrency 3` after `--resume`.
- Estimated spend: $5.81, with cache writes priced as plain input.

Both profiles passed all 36 runs. Lean was about 3% cheaper per run ($0.0793 against $0.0821) with
the same mean turns (3.7). No task lost accuracy under lean, but every task also passes on the
weakest model in the baseline, so this round cannot show a section of the guided prompt being
needed; it only shows lean costs nothing in accuracy on these tasks.
