# Baseline with the hard tasks, 2026-12-09

The 21 tasks (the first 12 and the nine `hard-*` ones), 3 repetitions, the built-in prompt, three
models through the OrganizaOne gateway. `report.md` and `results.json` are the runner's output with
local paths removed; the per-run logs stayed on the machine that ran it.

- CLI: 0.38.1 at the head of `feat/harness-eval`, `--max-session-turns 60`.
- The round was stopped once to fix the tasks the review flagged and resumed with `--resume`; runs
  of the changed tasks were dropped and run again. It ran with `--concurrency 3`, then 6.
- Estimated spend: $7.80. Cache writes were not reported by this CLI, so they are priced as plain
  input and the estimate runs high.

| Model             | All 21 tasks | The 9 hard tasks | Mean est. cost | Mean time (s) |
| ----------------- | -----------: | ---------------: | -------------: | ------------: |
| claude-sonnet-5-5 |  58/63 (92%) |      22/27 (81%) |        $0.0958 |          25.9 |
| mimo-v2.6-pro     |  59/63 (94%) |      23/27 (85%) |        $0.0124 |         234.3 |
| claude-haiku-5-5  |  59/63 (94%) |      23/27 (85%) |        $0.0105 |          43.9 |

What separates them now:

- `hard-cache-leak`: claude-sonnet-5-5 and claude-haiku-5-5 0/3, mimo-v2.6-pro 3/3. Both copy in
  the callers instead of making the catalog hand out copies, which `docs/pricing.md` asks for.
- `hard-config-precedence`: mimo-v2.6-pro 1/3 (two runs hit the 15-minute timeout),
  claude-haiku-5-5 2/3.
- `hard-semver-ranges`: claude-sonnet-5-5 1/3.
- `hard-queue-race` and `hard-unified-diff`: mimo-v2.6-pro 2/3.

No model drops below 80% on the hard tasks as a whole, so a pass rate still moves little with
three repetitions; per task, the gaps above are where a prompt or tool change would show.

21 mimo-v2.6-pro runs have no usage: with `--output-format json` the CLI's stdout stopped at
exactly 64 KiB, so the result message was cut off. Their pass or fail comes from the check and
stands; their cost is imputed from the model's other runs. That truncation is a CLI defect, tracked
apart from this change.
