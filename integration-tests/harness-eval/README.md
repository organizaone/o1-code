# Harness eval

Measures how the harness does on real models: each task runs through the bundled CLI in headless
mode (`-p … --output-format json --yolo`), once per model, prompt variant and repetition, and its
check decides whether the task was solved. The runner records pass/fail, tokens, an estimated cost,
turns and time, and writes `results.json` and `report.md` with one table per variant.

It spends real tokens against whatever provider the CLI resolves, so it runs by hand and never in CI.

## Running it

```bash
npm run bundle
node scripts/o1/harness-eval.mjs --models <id>,<id> --reps 3 --max-cost-usd 5
node scripts/o1/harness-eval.mjs --models <id> --variants baseline,path/to/lean.md
node scripts/o1/harness-eval.mjs --models <id> --dry-run
```

- `--models` are model ids passed to the CLI as `--model`; the provider is the one in your settings.
  Arguments after `--` go to every CLI run as they are (`--auth-type`, `--max-session-turns`, …).
- `--variants` takes `baseline` (the built-in prompt), `profile:lean` or `profile:guided` (the
  built-in prompt under that prompt profile, through `O1CODE_PROMPT_PROFILE`) and system prompt
  files, which reach the CLI through `O1CODE_SYSTEM_MD`. `O1CODE_WRITE_SYSTEM_MD` exports the
  current prompt to start one from.
- `--max-cost-usd` stops scheduling new runs once the estimated spend reaches the cap. A run already
  going finishes, so the total can pass the cap by one run. It needs a price for every model in
  `prices.json` (US dollars per million tokens: input, output, cache read, cache write). A run that
  ends without a usage report is charged as the dearest run of the same model so far; if there is
  none yet, the eval stops, since the cap can no longer be enforced.
- `--concurrency <n>` runs n at once; the runs mostly wait on the provider. Under a cap, each run
  in flight is reserved at the dearest cost seen for its model, and a model runs alone until it has
  finished one run, so parallel runs keep the cap as tight as running one at a time does.
- A run the provider or the gateway breaks off (the CLI reports an `[API Error…]` result) is
  recorded as `infra-error`, left out of the tables (its cost still counts) and retried once.
- `--resume <dir>` keeps the finished runs in an earlier output directory, runs the rest and writes
  the results back there. The cap counts the spend already in it.
- Results go to `ops/harness-eval/<time>/` unless `--out` says otherwise, with each run's stdout,
  stderr, diff and check output under `runs/`.
- Repetitions are the outer loop, so a run cut short still covers every cell once.

The cost is an estimate. `input_tokens` from the CLI includes cached tokens, which are priced at the
cache-read rate. The CLI's headless result does not report cache writes yet: `results.json` records
them as `null` and they are priced as plain input.

Ctrl+C (or SIGTERM, SIGHUP) cancels the runs in flight, leaves them out of the results and writes what ran
so far; a second one quits at once. Anything a run leaves running in the background is killed when
the run ends.

To check the pipeline without spending anything, run it against the fake OpenAI server (every check
fails, since the fake model only answers in text):

```bash
npx tsx integration-tests/harness-eval/fake-server-run.ts
```

## Adding a task

A task is a directory under `tasks/` with a `task.json`:

```json
{
  "prompt": "What the agent is asked to do.",
  "fixture": "name-of-a-directory-under-fixtures",
  "check": "a shell command that exits 0 when the task is solved",
  "timeoutSec": 300
}
```

The fixture is copied into a fresh temporary git repository for each run. Files in the task's
`check/` directory are copied into `.harness-check/` after the agent is done, over anything it put
there, so the check cannot be passed by editing it. Keep fixtures small and free of dependencies.

Each task also has a reference solution in `solution/`: files laid over the fixture, plus an optional
`solution.remove` next to it that lists files the solution deletes. `scripts/o1/harness-eval.test.mjs`
checks that every task fails as shipped and passes with its solution, so a check that is too loose
or too strict is caught before it skews a pass rate. The runner never shows the solution to the
agent.
