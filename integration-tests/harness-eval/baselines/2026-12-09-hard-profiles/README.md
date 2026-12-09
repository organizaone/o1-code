# Prompt profiles with the hard tasks, 2026-12-09

The 21 tasks, 3 repetitions, claude-sonnet-5-5 through the OrganizaOne gateway, with the `guided`
and `lean` prompt profiles of `feat/harness-prompt` rebased locally onto `feat/harness-eval-hard`.
`report.md` and `results.json` are the runner's output with local paths removed.

- `--max-session-turns 60`, `--concurrency 3`. The round was stopped once to fix the tasks the
  review flagged and resumed; runs of the changed tasks were dropped and run again.
- Estimated spend: $12.45 (cache writes priced as plain input).

| Profile | All 21 tasks | The 9 hard tasks | Mean est. cost | Mean turns | Mean time (s) |
| ------- | -----------: | ---------------: | -------------: | ---------: | ------------: |
| guided  |  59/63 (94%) |            23/27 |        $0.0999 |        4.1 |          27.2 |
| lean    |  59/63 (94%) |            23/27 |        $0.0978 |        4.2 |          27.7 |

Both fail the same runs: `hard-cache-leak` 0/3 and `hard-semver-ranges` 2/3. With these tasks and
three repetitions, the lean profile shows no loss of accuracy on claude-sonnet-5-5; it costs about
2% less per run.
