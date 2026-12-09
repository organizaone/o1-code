/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  estimateCostUsd,
  extractResult,
  loadTasks,
  normalizeUsage,
  parseCliArgs,
  parseVariants,
  planRuns,
  redactArgs,
  renderMarkdown,
  runEval,
  summarize,
} from './harness-eval.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = resolve(here, '..', '..', 'integration-tests', 'harness-eval');
const tasksDir = join(evalDir, 'tasks');
const fixturesDir = join(evalDir, 'fixtures');
const FIRST_THREE = ['add-slugify', 'fix-range', 'rename-total'];

// Stands in for dist/cli.js: fixes the range bug when asked to, can hang, and
// reports which system prompt override it was given.
const STUB_CLI = `
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const prompt = args[args.indexOf('-p') + 1];
const model = args[args.indexOf('--model') + 1];
if (prompt.startsWith('BG:')) {
  const { spawn } = await import('node:child_process');
  const bg = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  bg.unref();
  writeFileSync(prompt.slice(3), String(bg.pid));
}
if (prompt.startsWith('GATEWAY:')) {
  // Breaks off once, then succeeds: the marker file remembers the first try.
  const marker = prompt.slice(8).split(' ')[0];
  if (!existsSync(marker)) {
    writeFileSync(marker, '1');
    process.stdout.write(JSON.stringify([{ type: 'result', subtype: 'error_during_execution', is_error: true, num_turns: 1, duration_ms: 10, usage: { input_tokens: 10, output_tokens: 1 }, error: { message: '[API Error: The gateway request did not complete with a confirmed result.]' } }]));
    process.exit(1);
  }
}
if (prompt.includes('NOJSON')) process.stdout.write('crashed');
else if (prompt.includes('HANG')) setInterval(() => {}, 1000);
else {
  if (prompt.includes('src/range.js')) {
    const file = 'src/range.js';
    writeFileSync(file, readFileSync(file, 'utf8').replace('i <= end', 'i < end'));
  }
  const result = {
    type: 'result',
    subtype: 'success',
    is_error: false,
    duration_ms: 1500,
    num_turns: 3,
    result: JSON.stringify({ model, systemMd: process.env.O1CODE_SYSTEM_MD ?? null, profile: process.env.O1CODE_PROMPT_PROFILE ?? null, extra: args.slice(args.indexOf('--model') + 2) }),
    usage: { input_tokens: 1000000, output_tokens: 100000, cache_read_input_tokens: 400000 },
  };
  process.stdout.write(JSON.stringify([{ type: 'system', subtype: 'init' }, result]));
}
`;

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'harness-eval-test-'));
  const cli = join(dir, 'stub-cli.mjs');
  writeFileSync(cli, STUB_CLI);
  const prices = join(dir, 'prices.json');
  writeFileSync(
    prices,
    JSON.stringify({
      models: { m: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 } },
    }),
  );
  return { dir, cli, prices };
}

function baseConfig(s, overrides = {}) {
  return {
    models: ['m'],
    variants: parseVariants('baseline'),
    tasksDir,
    fixturesDir,
    only: [],
    reps: 1,
    maxCostUsd: undefined,
    pricesFile: s.prices,
    cli: s.cli,
    home: undefined,
    out: join(s.dir, 'out'),
    keepWorkdirs: false,
    dryRun: false,
    extraArgs: [],
    ...overrides,
  };
}

test('parseCliArgs takes a concurrency and refuses a bad one', () => {
  assert.equal(parseCliArgs(['--models', 'a']).concurrency, 1);
  assert.equal(
    parseCliArgs(['--models', 'a', '--concurrency', '6']).concurrency,
    6,
  );
  assert.throws(
    () => parseCliArgs(['--models', 'a', '--concurrency', '0']),
    /--concurrency must be a positive integer/,
  );
});

test('parseCliArgs splits runner options from CLI arguments at "--"', () => {
  const config = parseCliArgs([
    '--models',
    'a, b',
    '--reps',
    '2',
    '--max-cost-usd',
    '5',
    '--',
    '--auth-type',
    'openai',
  ]);
  assert.deepEqual(config.models, ['a', 'b']);
  assert.equal(config.reps, 2);
  assert.equal(config.maxCostUsd, 5);
  assert.deepEqual(config.extraArgs, ['--auth-type', 'openai']);
  assert.equal(
    config.fixturesDir,
    resolve(dirname(config.tasksDir), 'fixtures'),
  );
});

test('parseCliArgs rejects bad input', () => {
  assert.throws(() => parseCliArgs([]), /--models is required/);
  assert.throws(() => parseCliArgs(['--models', 'a', '--reps', '0']), /--reps/);
  assert.throws(
    () => parseCliArgs(['--models', 'a', '--max-cost-usd', 'x']),
    /--max-cost-usd/,
  );
  assert.throws(() => parseCliArgs(['--models', 'a', 'stray']), /after "--"/);
});

test('parseVariants names files by their base name or an explicit name', () => {
  const variants = parseVariants('baseline,prompts/lean.md,short=/tmp/x.md');
  assert.deepEqual(
    variants.map((v) => v.name),
    ['baseline', 'lean', 'short'],
  );
  assert.equal(variants[0].systemMd, null);
  assert.equal(variants[2].systemMd, resolve('/tmp/x.md'));
  assert.throws(() => parseVariants('a.md,a=b.md'), /used twice/);
  assert.throws(() => parseVariants('baseline=x.md'), /other than "baseline"/);
  assert.deepEqual(parseVariants('profile:lean')[0], {
    name: 'lean',
    systemMd: null,
    promptProfile: 'lean',
  });
});

test('extractResult finds the result in a JSON array or in JSON lines', () => {
  const result = { type: 'result', num_turns: 2 };
  assert.deepEqual(
    extractResult(JSON.stringify([{ type: 'assistant' }, result])),
    result,
  );
  assert.deepEqual(
    extractResult(
      `noise\n${JSON.stringify({ type: 'system' })}\n${JSON.stringify(result)}\n`,
    ),
    result,
  );
  assert.equal(extractResult('not json at all'), null);
  assert.equal(extractResult(''), null);
});

test('estimateCostUsd prices cached tokens apart from the rest of the input', () => {
  const usage = normalizeUsage({
    input_tokens: 1_000_000,
    output_tokens: 100_000,
    cache_read_input_tokens: 400_000,
    cache_creation_input_tokens: 100_000,
  });
  const price = { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 };
  // 500k plain input, 100k output, 400k cache read, 100k cache write.
  assert.equal(estimateCostUsd(usage, price), 1.5 + 1.5 + 0.12 + 0.375);
  assert.equal(estimateCostUsd(usage, undefined), null);
});

test('planRuns puts the repetition outermost', () => {
  const runs = planRuns(
    [{ id: 't1' }, { id: 't2' }],
    ['m1', 'm2'],
    [{ name: 'v' }],
    2,
  );
  assert.equal(runs.length, 8);
  assert.deepEqual(
    runs.slice(0, 4).map((r) => r.rep),
    [1, 1, 1, 1],
  );
  assert.deepEqual(
    runs.slice(0, 2).map((r) => `${r.task.id}/${r.model}`),
    ['t1/m1', 't1/m2'],
  );
});

test('the shipped tasks load and their fixtures exist', () => {
  const tasks = loadTasks(tasksDir, fixturesDir);
  assert.ok(tasks.length >= 12, `${tasks.length} tasks`);
  for (const task of tasks)
    assert.ok(task.checkDir, `${task.id} has hidden checks`);
  assert.throws(
    () => loadTasks(tasksDir, fixturesDir, ['nope']),
    /unknown task/,
  );
});

test('a run records pass/fail, usage, cost, turns and writes the report', async () => {
  const s = scratch();
  try {
    const data = await runEval(baseConfig(s, { only: FIRST_THREE }), () => {});
    const byTask = Object.fromEntries(data.runs.map((r) => [r.task, r]));
    assert.equal(byTask['fix-range'].status, 'pass');
    assert.equal(byTask['add-slugify'].status, 'fail');
    assert.equal(byTask['rename-total'].status, 'fail');
    const run = byTask['fix-range'];
    assert.deepEqual(run.usage, {
      input: 1_000_000,
      output: 100_000,
      cacheRead: 400_000,
      cacheWrite: null,
    });
    assert.equal(run.numTurns, 3);
    assert.equal(run.durationMs, 1500);
    assert.ok(Math.abs(run.estCostUsd - (1.8 + 1.5 + 0.12)) < 1e-9);
    assert.match(
      readFileSync(join(run.outputDir, 'diff.patch'), 'utf8'),
      /-.*i <= end[\s\S]*\+.*i < end/,
    );
    const saved = JSON.parse(
      readFileSync(join(s.dir, 'out', 'results.json'), 'utf8'),
    );
    assert.equal(saved.runs.length, 3);
    const report = readFileSync(join(s.dir, 'out', 'report.md'), 'utf8');
    assert.match(report, /## Variant: baseline/);
    assert.match(report, /\| m \| 3 \| 33% \|/);
    assert.match(report, /\| fix-range \| 1\/1 \|/);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('the cost cap stops scheduling and says so', async () => {
  const s = scratch();
  try {
    const logs = [];
    const data = await runEval(
      baseConfig(s, { maxCostUsd: 1, only: FIRST_THREE }),
      (line) => logs.push(line),
    );
    assert.equal(data.runs.filter((r) => r.status !== 'skipped').length, 1);
    assert.equal(data.runs.filter((r) => r.status === 'skipped').length, 2);
    assert.match(
      data.meta.stoppedReason,
      /reached the cap of \$1\.0000; 2 run\(s\) not started/,
    );
    assert.ok(logs.some((line) => line.startsWith('Stopped:')));
    assert.match(renderMarkdown(data), /Stopped early/);
    const row = summarize(data.runs, data.meta.variants, data.meta.models)[0];
    assert.equal(row.runs, 1);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('runs in parallel give the same results as one at a time', async () => {
  const s = scratch();
  try {
    const data = await runEval(
      baseConfig(s, { only: FIRST_THREE, concurrency: 3 }),
      () => {},
    );
    const byTask = Object.fromEntries(data.runs.map((r) => [r.task, r.status]));
    assert.deepEqual(byTask, {
      'add-slugify': 'fail',
      'fix-range': 'pass',
      'rename-total': 'fail',
    });
    assert.equal(data.meta.concurrency, 3);
    assert.match(renderMarkdown(data), /Concurrency: 3 runs at once/);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('parallel runs reserve their cost, so the cap holds as it does one at a time', async () => {
  // Each stub run costs $3.42. Without a reservation, three runs would start
  // at once under a $1 cap and a $5 cap alike.
  for (const [cap, ran] of [
    [1, 1],
    [5, 2],
  ]) {
    const s = scratch();
    try {
      const data = await runEval(
        baseConfig(s, { only: FIRST_THREE, concurrency: 3, maxCostUsd: cap }),
        () => {},
      );
      assert.equal(
        data.runs.filter((r) => r.status !== 'skipped').length,
        ran,
        `cap $${cap}`,
      );
      assert.equal(data.runs.length, 3);
    } finally {
      rmSync(s.dir, { recursive: true, force: true });
    }
  }
});

test('a gateway error is retried once and kept out of the pass rate', async () => {
  const s = scratch();
  try {
    const tasks = join(s.dir, 'tasks');
    mkdirSync(join(tasks, 'flaky'), { recursive: true });
    writeFileSync(
      join(tasks, 'flaky', 'task.json'),
      JSON.stringify({
        prompt: `GATEWAY:${join(s.dir, 'marker')} fix src/range.js`,
        fixture: 'fix-range',
        check: 'grep -q "i < end" src/range.js',
      }),
    );
    const logs = [];
    const data = await runEval(baseConfig(s, { tasksDir: tasks }), (line) =>
      logs.push(line),
    );
    assert.deepEqual(
      data.runs.map((r) => r.status),
      ['infra-error', 'pass'],
    );
    assert.ok(logs.some((line) => line.includes('retrying once')));
    const [row] = data.summary;
    assert.equal(row.runs, 1);
    assert.equal(row.passRate, 1);
    assert.match(renderMarkdown(data), /1 run\(s\) broke off/);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('--resume keeps the finished runs and runs only the rest', async () => {
  const s = scratch();
  try {
    await runEval(baseConfig(s, { only: ['fix-range'] }), () => {});
    const logs = [];
    const data = await runEval(
      baseConfig(s, {
        only: FIRST_THREE,
        out: undefined,
        resume: join(s.dir, 'out'),
      }),
      (line) => logs.push(line),
    );
    assert.ok(logs.includes('Resuming: 1 finished run(s) kept, 2 to go.'));
    assert.equal(data.runs.length, 3);
    assert.equal(data.outDir, join(s.dir, 'out'));
    assert.ok(Math.abs(data.meta.estimatedSpendUsd - 3 * 3.42) < 1e-9);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('a cost cap refuses a model without a price', async () => {
  const s = scratch();
  try {
    await assert.rejects(
      runEval(baseConfig(s, { models: ['unpriced'], maxCostUsd: 1 }), () => {}),
      /missing in .*: unpriced/,
    );
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('variants reach the CLI through O1CODE_SYSTEM_MD or O1CODE_PROMPT_PROFILE and the baseline never does', async () => {
  const s = scratch();
  try {
    const promptFile = join(s.dir, 'lean.md');
    writeFileSync(promptFile, 'You are terse.');
    const data = await runEval(
      baseConfig(s, {
        only: ['fix-range'],
        variants: parseVariants(`baseline,${promptFile},profile:guided`),
        env: {
          ...process.env,
          O1CODE_SYSTEM_MD: '/stray/override.md',
          O1CODE_PROMPT_PROFILE: 'lean',
        },
        extraArgs: ['--max-session-turns', '4'],
      }),
      () => {},
    );
    const seen = Object.fromEntries(
      data.runs.map((r) => [
        r.variant,
        JSON.parse(
          JSON.parse(readFileSync(join(r.outputDir, 'stdout.json'), 'utf8'))[1]
            .result,
        ),
      ]),
    );
    assert.equal(seen.baseline.systemMd, null);
    assert.equal(seen.baseline.profile, null);
    assert.equal(seen.lean.systemMd, promptFile);
    assert.equal(seen.guided.profile, 'guided');
    assert.equal(seen.guided.systemMd, null);
    assert.deepEqual(seen.lean.extra, ['--max-session-turns', '4']);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('a run past its timeout is killed and recorded as a timeout', async () => {
  const s = scratch();
  try {
    const tasks = join(s.dir, 'tasks');
    mkdirSync(join(tasks, 'hang'), { recursive: true });
    writeFileSync(
      join(tasks, 'hang', 'task.json'),
      JSON.stringify({
        prompt: 'HANG',
        fixture: 'fix-range',
        check: 'exit 1',
        timeoutSec: 1,
      }),
    );
    const data = await runEval(baseConfig(s, { tasksDir: tasks }), () => {});
    const [run] = data.runs;
    assert.equal(run.status, 'timeout');
    assert.equal(run.usageMissing, true);
    assert.ok(existsSync(join(run.outputDir, 'stderr.txt')));
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('redactArgs masks secret values in the recorded CLI arguments', () => {
  assert.deepEqual(
    redactArgs([
      '--openai-api-key',
      'sk-1',
      '--auth-type',
      'openai',
      '--api-token=abc',
      '--model',
      'x',
    ]),
    [
      '--openai-api-key',
      '***',
      '--auth-type',
      'openai',
      '--api-token=***',
      '--model',
      'x',
    ],
  );
});

function writeTasks(dir, tasks) {
  const root = join(dir, 'tasks');
  for (const [id, task] of Object.entries(tasks)) {
    mkdirSync(join(root, id), { recursive: true });
    writeFileSync(
      join(root, id, 'task.json'),
      JSON.stringify({ fixture: 'fix-range', check: 'exit 1', ...task }),
    );
  }
  return root;
}

test('under a cap, a run without a usage report is charged as the dearest run of its model', async () => {
  const s = scratch();
  try {
    const tasks = writeTasks(s.dir, {
      'a-ok': { prompt: 'fix src/range.js' },
      'b-crash': { prompt: 'NOJSON' },
    });
    const data = await runEval(
      baseConfig(s, { tasksDir: tasks, maxCostUsd: 100 }),
      () => {},
    );
    const [ok, crash] = data.runs;
    assert.equal(crash.status, 'error');
    assert.equal(crash.estCostUsd, null);
    assert.equal(crash.imputedCostUsd, ok.estCostUsd);
    assert.ok(Math.abs(data.meta.estimatedSpendUsd - 2 * ok.estCostUsd) < 1e-9);
    const [row] = data.summary;
    assert.equal(row.runs, 2);
    assert.equal(row.meanInput, 1_000_000);
    assert.equal(row.usageMissing, 1);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('under a cap, a first run without a usage report stops the eval', async () => {
  const s = scratch();
  try {
    const tasks = writeTasks(s.dir, { crash: { prompt: 'NOJSON' } });
    const data = await runEval(
      baseConfig(s, { tasksDir: tasks, maxCostUsd: 100, reps: 2 }),
      () => {},
    );
    assert.deepEqual(
      data.runs.map((r) => r.status),
      ['error', 'skipped'],
    );
    assert.match(data.meta.stoppedReason, /cost is unknown/);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('processes the agent left in the background are killed when its run ends', async () => {
  if (process.platform === 'win32') return;
  const s = scratch();
  try {
    const pidFile = join(s.dir, 'bg.pid');
    const tasks = writeTasks(s.dir, { bg: { prompt: `BG:${pidFile}` } });
    await runEval(baseConfig(s, { tasksDir: tasks }), () => {});
    const pid = Number(readFileSync(pidFile, 'utf8'));
    await new Promise((done) => setTimeout(done, 200));
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

// Every shipped task must fail as shipped and pass with its reference
// solution, so a check that is too loose or too strict shows up here and not
// as a misleading pass rate.
function runTaskCheck(task, overlay) {
  const dir = mkdtempSync(join(tmpdir(), `harness-eval-task-${task.id}-`));
  try {
    cpSync(task.fixtureDir, dir, { recursive: true });
    if (overlay) {
      cpSync(overlay, dir, { recursive: true });
      // Files the solution deletes, one path per line.
      const removals = `${overlay}.remove`;
      if (existsSync(removals)) {
        for (const line of readFileSync(removals, 'utf8').split('\n')) {
          if (line.trim()) rmSync(join(dir, line.trim()), { force: true });
        }
      }
    }
    if (task.checkDir)
      cpSync(task.checkDir, join(dir, '.harness-check'), { recursive: true });
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync('/bin/sh', ['-c', task.check], {
      cwd: dir,
      env,
      encoding: 'utf8',
    });
    return { status: r.status, output: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const task of loadTasks(tasksDir, fixturesDir)) {
  test(
    `task ${task.id}: the check fails as shipped and passes when solved`,
    { skip: process.platform === 'win32' },
    () => {
      const solution = join(tasksDir, task.id, 'solution');
      assert.ok(existsSync(solution), `${task.id} has a reference solution`);
      assert.notEqual(runTaskCheck(task).status, 0, 'unsolved fixture fails');
      const solved = runTaskCheck(task, solution);
      assert.equal(solved.status, 0, solved.output);
    },
  );
}
