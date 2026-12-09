# Baseline, 2026-12-09

The first full round of the harness eval: the 12 tasks, 3 repetitions, the built-in prompt, three
models through the OrganizaOne gateway. `report.md` and `results.json` are the runner's output with
local paths removed; the per-run logs stayed on the machine that ran it.

- CLI: 0.38.1 at the head of `feat/harness-eval`, `--max-session-turns 60`.
- The first 45 runs went one at a time; the rest ran with `--concurrency 3` after `--resume`, which
  is why the report's start time is when it resumed.
- One run (rename-event, claude-sonnet-5-5, rep 1) broke off with a gateway error, not a model
  failure; it was run again on resume and passed. Its cost is not in the estimate.
- Estimated spend: $3.60. Cache writes were not reported by this CLI, so they are priced as plain
  input and the estimate runs high.

Every model passed every task (108/108). The tasks no longer separate these models; what still
separates them is cost, turns and time. Harder tasks are needed before a pass rate can show a
prompt or tool change getting worse.
