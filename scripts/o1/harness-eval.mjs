#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

// Measures the harness on real models: runs each task × model × prompt
// variant × repetition through the bundled CLI in headless mode, checks the
// result with the task's own command, and records pass/fail, tokens, an
// estimated cost, turns and time. Runs one at a time on purpose: parallel
// runs share the provider's rate limits and the machine, and both skew time.
// It spends real tokens against whatever provider the CLI resolves; it is a
// manual tool and never part of CI.

import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const evalDir = join(root, 'integration-tests', 'harness-eval');

export const DEFAULTS = Object.freeze({
  tasks: join(evalDir, 'tasks'),
  prices: join(evalDir, 'prices.json'),
  cli: join(root, 'dist', 'cli.js'),
  reps: 3,
  timeoutSec: 600,
  checkTimeoutSec: 120,
});

const CHECK_DIR_NAME = '.harness-check';
const KILL_GRACE_MS = 5000;

const USAGE = `Usage: node scripts/o1/harness-eval.mjs --models <id,id> [options] [-- <extra CLI args>]

  --models <ids>         Model ids, comma-separated, passed to the CLI as --model (required)
  --variants <list>      Comma-separated: "baseline" and/or system prompt files, used
                         through O1CODE_SYSTEM_MD; name one as name=path (default: baseline)
  --tasks <dir>          Task directories, each with a task.json (default: integration-tests/harness-eval/tasks)
  --fixtures <dir>       Fixture directories (default: the fixtures directory next to --tasks)
  --only <ids>           Run only these task ids
  --reps <n>             Repetitions of each cell (default: ${DEFAULTS.reps})
  --max-cost-usd <n>     Stop scheduling runs once the estimated spend reaches n
  --concurrency <n>      Runs at once (default: 1); the cost cap reserves each
                         run in flight at the dearest cost seen for its model
  --resume <dir>         Keep the finished runs of an earlier --out directory and
                         run only the rest; results go back to that directory
  --prices <file>        Prices per million tokens (default: integration-tests/harness-eval/prices.json)
  --cli <file>           The CLI bundle to run (default: dist/cli.js)
  --home <dir>           Run the CLI with this O1CODE_HOME instead of the user's
  --out <dir>            Where results.json and report.md go (default: ops/harness-eval/<time>)
  --keep-workdirs        Keep each run's working copy
  --dry-run              Print the plan and stop
  -h, --help             Show this help

Arguments after "--" go to every CLI run as they are (for example --auth-type,
--max-session-turns).`;

/** Splits argv at the first "--": runner options before, CLI arguments after. */
export function parseCliArgs(argv) {
  const split = argv.indexOf('--');
  const own = split === -1 ? argv : argv.slice(0, split);
  const extraArgs = split === -1 ? [] : argv.slice(split + 1);
  const { values, positionals } = parseArgs({
    args: own,
    allowPositionals: true,
    options: {
      models: { type: 'string' },
      variants: { type: 'string', default: 'baseline' },
      tasks: { type: 'string', default: DEFAULTS.tasks },
      fixtures: { type: 'string' },
      only: { type: 'string' },
      reps: { type: 'string', default: String(DEFAULTS.reps) },
      'max-cost-usd': { type: 'string' },
      concurrency: { type: 'string', default: '1' },
      resume: { type: 'string' },
      prices: { type: 'string', default: DEFAULTS.prices },
      cli: { type: 'string', default: DEFAULTS.cli },
      home: { type: 'string' },
      out: { type: 'string' },
      'keep-workdirs': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) return { help: true };
  if (positionals.length > 0) {
    throw new Error(
      `unexpected argument "${positionals[0]}"; put CLI arguments after "--"`,
    );
  }
  const models = splitList(values.models);
  if (models.length === 0) throw new Error('--models is required');
  const reps = Number(values.reps);
  if (!Number.isInteger(reps) || reps < 1) {
    throw new Error('--reps must be a positive integer');
  }
  let maxCostUsd;
  if (values['max-cost-usd'] !== undefined) {
    maxCostUsd = Number(values['max-cost-usd']);
    if (!Number.isFinite(maxCostUsd) || maxCostUsd <= 0) {
      throw new Error('--max-cost-usd must be a positive number');
    }
  }
  const concurrency = Number(values.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error('--concurrency must be a positive integer');
  }
  const tasksDir = resolve(values.tasks);
  return {
    help: false,
    models,
    variants: parseVariants(values.variants),
    tasksDir,
    fixturesDir: resolve(
      values.fixtures ?? join(dirname(tasksDir), 'fixtures'),
    ),
    only: splitList(values.only),
    reps,
    maxCostUsd,
    concurrency,
    resume: values.resume === undefined ? undefined : resolve(values.resume),
    pricesFile: resolve(values.prices),
    cli: resolve(values.cli),
    home: values.home === undefined ? undefined : resolve(values.home),
    out: values.out === undefined ? undefined : resolve(values.out),
    keepWorkdirs: values['keep-workdirs'],
    dryRun: values['dry-run'],
    extraArgs,
  };
}

function splitList(value) {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** "baseline" keeps the built-in prompt; anything else is a system prompt file. */
export function parseVariants(value) {
  const variants = splitList(value).map((item) => {
    if (item === 'baseline') return { name: 'baseline', systemMd: null };
    // `profile:lean` runs the built-in prompt under another prompt profile.
    const profile = /^profile:(lean|guided)$/.exec(item);
    if (profile) {
      return { name: profile[1], systemMd: null, promptProfile: profile[1] };
    }
    const eq = item.indexOf('=');
    const name = eq === -1 ? basename(item, extname(item)) : item.slice(0, eq);
    const file = resolve(eq === -1 ? item : item.slice(eq + 1));
    if (!name || name === 'baseline') {
      throw new Error(`variant "${item}" needs a name other than "baseline"`);
    }
    return { name, systemMd: file };
  });
  if (variants.length === 0) throw new Error('--variants is empty');
  const seen = new Set();
  for (const variant of variants) {
    if (seen.has(variant.name)) {
      throw new Error(`variant name "${variant.name}" is used twice`);
    }
    seen.add(variant.name);
  }
  return variants;
}

/** Reads every <tasksDir>/<id>/task.json and checks its shape. */
export function loadTasks(tasksDir, fixturesDir, only = []) {
  if (!existsSync(tasksDir)) throw new Error(`no tasks directory: ${tasksDir}`);
  const ids = readdirSync(tasksDir)
    .filter((name) => existsSync(join(tasksDir, name, 'task.json')))
    .sort();
  const unknown = only.filter((id) => !ids.includes(id));
  if (unknown.length > 0)
    throw new Error(`unknown task: ${unknown.join(', ')}`);
  const tasks = ids
    .filter((id) => only.length === 0 || only.includes(id))
    .map((id) => {
      const taskDir = join(tasksDir, id);
      const raw = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'));
      const where = `task ${id}`;
      for (const key of ['prompt', 'fixture', 'check']) {
        if (typeof raw[key] !== 'string' || raw[key].trim() === '') {
          throw new Error(`${where}: "${key}" must be a non-empty string`);
        }
      }
      const timeoutSec = raw.timeoutSec ?? DEFAULTS.timeoutSec;
      if (typeof timeoutSec !== 'number' || !(timeoutSec > 0)) {
        throw new Error(`${where}: "timeoutSec" must be a positive number`);
      }
      const fixtureDir = resolve(fixturesDir, raw.fixture);
      if (!existsSync(fixtureDir) || !statSync(fixtureDir).isDirectory()) {
        throw new Error(`${where}: no fixture directory ${fixtureDir}`);
      }
      const checkDir = join(taskDir, 'check');
      return {
        id,
        prompt: raw.prompt,
        fixtureDir,
        check: raw.check,
        timeoutSec,
        checkDir: existsSync(checkDir) ? checkDir : null,
      };
    });
  if (tasks.length === 0) throw new Error(`no tasks in ${tasksDir}`);
  return tasks;
}

/** Prices per million tokens by model id; every field must be a number. */
export function loadPrices(file) {
  if (!existsSync(file)) return {};
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const models = raw.models ?? {};
  for (const [model, price] of Object.entries(models)) {
    for (const key of ['input', 'output', 'cacheRead', 'cacheWrite']) {
      if (typeof price?.[key] !== 'number' || price[key] < 0) {
        throw new Error(`${file}: ${model}.${key} must be a number >= 0`);
      }
    }
  }
  return models;
}

/**
 * Repetition outermost, so a run cut short by the cost cap still covers
 * every cell once before any cell gets its second sample.
 */
export function planRuns(tasks, models, variants, reps) {
  const runs = [];
  for (let rep = 1; rep <= reps; rep++) {
    for (const task of tasks) {
      for (const model of models) {
        for (const variant of variants) {
          runs.push({ task, model, variant, rep });
        }
      }
    }
  }
  return runs;
}

/**
 * The final result message of `--output-format json`, which prints one JSON
 * array of every message; falls back to line-delimited JSON.
 */
export function extractResult(stdout) {
  const isResult = (value) =>
    value !== null && typeof value === 'object' && value.type === 'result';
  const pick = (parsed) => {
    if (Array.isArray(parsed)) return parsed.findLast(isResult) ?? null;
    return isResult(parsed) ? parsed : null;
  };
  try {
    return pick(JSON.parse(stdout));
  } catch {
    // Not one document: look for a result line, last first.
  }
  const lines = stdout.split('\n').reverse();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) continue;
    try {
      const found = pick(JSON.parse(trimmed));
      if (found) return found;
    } catch {
      // Not JSON; keep looking.
    }
  }
  return null;
}

export function normalizeUsage(usage) {
  const count = (value) =>
    typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return {
    input: count(usage?.input_tokens),
    output: count(usage?.output_tokens),
    cacheRead: count(usage?.cache_read_input_tokens),
    // The CLI's headless result does not report cache writes today; null keeps
    // that apart from a measured zero.
    cacheWrite:
      typeof usage?.cache_creation_input_tokens === 'number'
        ? usage.cache_creation_input_tokens
        : null,
  };
}

/**
 * The CLI reports input_tokens as the whole prompt, cached part included, so
 * the cached and cache-written tokens are taken out before pricing the rest
 * at the plain input price. Null when the model has no price.
 */
export function estimateCostUsd(usage, price) {
  if (!price) return null;
  const cacheWrite = usage.cacheWrite ?? 0;
  const uncached = Math.max(0, usage.input - usage.cacheRead - cacheWrite);
  return (
    (uncached * price.input +
      usage.output * price.output +
      usage.cacheRead * price.cacheRead +
      cacheWrite * price.cacheWrite) /
    1_000_000
  );
}

const mean = (values) =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

/** One row per variant × model, over the runs that actually ran. */
export function summarize(records, variants, models) {
  const rows = [];
  for (const variant of variants) {
    for (const model of models) {
      const done = records.filter(
        (r) =>
          r.variant === variant.name &&
          r.model === model &&
          r.status !== 'skipped' &&
          r.status !== 'interrupted' &&
          r.status !== 'infra-error',
      );
      const measured = done.filter((r) => !r.usageMissing);
      const costs = measured.map((r) => r.estCostUsd);
      rows.push({
        variant: variant.name,
        model,
        runs: done.length,
        passed: done.filter((r) => r.passed).length,
        passRate:
          done.length === 0
            ? null
            : done.filter((r) => r.passed).length / done.length,
        meanInput: mean(measured.map((r) => r.usage.input)),
        meanOutput: mean(measured.map((r) => r.usage.output)),
        meanCacheRead: mean(measured.map((r) => r.usage.cacheRead)),
        meanCacheWrite: mean(
          measured
            .filter((r) => r.usage.cacheWrite !== null)
            .map((r) => r.usage.cacheWrite),
        ),
        meanCostUsd: costs.some((c) => c === null) ? null : mean(costs),
        meanTurns: mean(
          done.filter((r) => r.numTurns !== null).map((r) => r.numTurns),
        ),
        meanDurationMs: mean(done.map((r) => r.durationMs)),
        usageMissing: done.filter((r) => r.usageMissing).length,
      });
    }
  }
  return rows;
}

const fmt = {
  int: (v) => (v === null ? '–' : Math.round(v).toLocaleString('en-US')),
  pct: (v) => (v === null ? '–' : `${Math.round(v * 100)}%`),
  usd: (v) => (v === null ? '–' : `$${v.toFixed(4)}`),
  num: (v) => (v === null ? '–' : v.toFixed(1)),
  sec: (v) => (v === null ? '–' : (v / 1000).toFixed(1)),
};

export function renderMarkdown({ meta, runs: records, summary }) {
  const lines = ['# Harness eval', ''];
  lines.push(`- Started: ${meta.startedAt}`);
  if (meta.finishedAt) lines.push(`- Finished: ${meta.finishedAt}`);
  lines.push(`- CLI: \`${meta.cli}\``);
  lines.push(`- Tasks: ${meta.tasks.join(', ')}; ${meta.reps} repetition(s)`);
  if (meta.extraArgs.length > 0) {
    lines.push(`- Extra CLI arguments: \`${meta.extraArgs.join(' ')}\``);
  }
  const cap =
    meta.maxCostUsd === undefined
      ? 'no cap'
      : `cap ${fmt.usd(meta.maxCostUsd)}`;
  lines.push(`- Estimated spend: ${fmt.usd(meta.estimatedSpendUsd)} (${cap})`);
  if (meta.stoppedReason)
    lines.push(`- **Stopped early:** ${meta.stoppedReason}`);
  const missing = records.filter((r) => r.usageMissing).length;
  if (missing > 0) {
    lines.push(
      `- ${missing} run(s) ended without a result message: they count in the pass rate and time, not in the token, cost and turn means; under a cap each is charged as the dearest run of its model`,
    );
  }
  const infra = records.filter((r) => r.status === 'infra-error').length;
  if (infra > 0) {
    lines.push(
      `- ${infra} run(s) broke off with a provider or gateway error: left out of the tables (their cost still counts) and retried once`,
    );
  }
  if ((meta.concurrency ?? 1) > 1) {
    lines.push(`- Concurrency: ${meta.concurrency} runs at once`);
  }
  if (
    records.some((r) => !r.usageMissing && r.status !== 'skipped') &&
    records.every((r) => r.usage.cacheWrite === null)
  ) {
    lines.push(
      '- The CLI reported no cache writes, so they are priced as plain input',
    );
  }
  lines.push('');
  for (const variant of meta.variants) {
    lines.push(`## Variant: ${variant.name}`, '');
    if (variant.systemMd)
      lines.push(`System prompt: \`${variant.systemMd}\``, '');
    if (variant.promptProfile)
      lines.push(`Prompt profile: \`${variant.promptProfile}\``, '');
    lines.push(
      '| Model | Runs | Pass rate | Mean tokens in | Mean tokens out | Mean cache read | Mean est. cost | Mean turns | Mean time (s) |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    for (const row of summary.filter((r) => r.variant === variant.name)) {
      lines.push(
        `| ${row.model} | ${row.runs} | ${fmt.pct(row.passRate)} | ${fmt.int(row.meanInput)} | ${fmt.int(row.meanOutput)} | ${fmt.int(row.meanCacheRead)} | ${fmt.usd(row.meanCostUsd)} | ${fmt.num(row.meanTurns)} | ${fmt.sec(row.meanDurationMs)} |`,
      );
    }
    lines.push('', 'Passes by task:', '');
    lines.push(`| Task | ${meta.models.join(' | ')} |`);
    lines.push(`| --- | ${meta.models.map(() => '---:').join(' | ')} |`);
    for (const task of meta.tasks) {
      const cells = meta.models.map((model) => {
        const done = records.filter(
          (r) =>
            r.task === task &&
            r.model === model &&
            r.variant === variant.name &&
            r.status !== 'skipped' &&
            r.status !== 'interrupted' &&
            r.status !== 'infra-error',
        );
        return `${done.filter((r) => r.passed).length}/${done.length}`;
      });
      lines.push(`| ${task} | ${cells.join(' | ')} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** Runs a child to completion or until the timeout, killing its whole group. */
function runProcess(command, args, options, timeoutMs, onSpawn) {
  return new Promise((resolvePromise) => {
    const started = Date.now();
    const useGroup = process.platform !== 'win32';
    let child;
    try {
      child = spawn(command, args, {
        ...options,
        detached: useGroup,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolvePromise({
        code: null,
        stdout: '',
        stderr: String(error),
        timedOut: false,
        wallMs: 0,
        spawnError: true,
      });
      return;
    }
    onSpawn?.(child);
    const out = [];
    const err = [];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    let timedOut = false;
    const kill = (signal) => {
      try {
        if (useGroup && child.pid) process.kill(-child.pid, signal);
        else child.kill(signal);
      } catch {
        // Already gone.
      }
    };
    let forceTimer;
    const timer = setTimeout(() => {
      timedOut = true;
      kill('SIGTERM');
      forceTimer = setTimeout(() => kill('SIGKILL'), KILL_GRACE_MS);
    }, timeoutMs);
    const finish = (code, spawnError = false, extra = '') => {
      clearTimeout(timer);
      clearTimeout(forceTimer);
      resolvePromise({
        code,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8') + extra,
        timedOut,
        wallMs: Date.now() - started,
        spawnError,
      });
    };
    child.on('error', (error) => finish(null, true, String(error)));
    child.on('close', (code) => {
      // Whatever the agent left running in the background (a dev server, a
      // watcher) would keep writing to the workdir during the check and pile
      // up across runs.
      if (useGroup) kill('SIGKILL');
      finish(code);
    });
  });
}

const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null';

function git(cwd, args) {
  return spawnSync(
    'git',
    [
      '-c',
      'user.name=harness-eval',
      '-c',
      'user.email=harness-eval@invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      `core.hooksPath=${devNull}`,
      ...args,
    ],
    { cwd, encoding: 'utf8' },
  );
}

/** A git repository holding the fixture, so the agent sees a normal project and the diff can be kept. */
function prepareWorkdir(task) {
  const workdir = mkdtempSync(join(tmpdir(), `o1-harness-eval-${task.id}-`));
  cpSync(task.fixtureDir, workdir, { recursive: true });
  // Without a fixture commit the diff would show the whole fixture as the
  // agent's change, so a failed step means no diff at all.
  const hasGit =
    git(workdir, ['init', '-q']).status === 0 &&
    git(workdir, ['add', '-A']).status === 0 &&
    git(workdir, ['commit', '-q', '-m', 'fixture']).status === 0;
  return { workdir, hasGit };
}

/**
 * Inside a node:test run, NODE_TEST_CONTEXT makes a nested `node --test`
 * report to its parent and exit 0 whatever its tests did, which would turn
 * every check into a pass.
 */
function childEnv(baseEnv) {
  const env = { ...baseEnv };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function cliEnv(baseEnv, variant, home) {
  const env = childEnv(baseEnv);
  // A dump request would write the prompt into the fixture; a stray override
  // from the caller's shell would silently turn the baseline into a variant.
  delete env.O1CODE_WRITE_SYSTEM_MD;
  delete env.O1CODE_SYSTEM_MD;
  delete env.O1CODE_PROMPT_PROFILE;
  if (variant.systemMd) env.O1CODE_SYSTEM_MD = variant.systemMd;
  if (variant.promptProfile) env.O1CODE_PROMPT_PROFILE = variant.promptProfile;
  if (home) {
    env.O1CODE_HOME = home;
    env.O1CODE_RUNTIME_DIR = home;
  }
  return env;
}

export async function runOne(
  { task, model, variant, rep },
  config,
  runDir,
  hooks = {},
) {
  mkdirSync(runDir, { recursive: true });
  const { workdir, hasGit } = prepareWorkdir(task);
  try {
    const cliArgs = [
      config.cli,
      '-p',
      task.prompt,
      '--output-format',
      'json',
      '--yolo',
      '--model',
      model,
      ...config.extraArgs,
    ];
    const cli = await runProcess(
      process.execPath,
      cliArgs,
      {
        cwd: workdir,
        env: cliEnv(config.env ?? process.env, variant, config.home),
      },
      task.timeoutSec * 1000,
      hooks.onSpawn,
    );
    writeFileSync(join(runDir, 'stdout.json'), cli.stdout);
    writeFileSync(join(runDir, 'stderr.txt'), cli.stderr);
    if (hasGit) {
      git(workdir, ['add', '-A']);
      const diff = git(workdir, ['diff', '--cached', '--no-color']);
      writeFileSync(join(runDir, 'diff.patch'), diff.stdout ?? '');
    }

    // The task's own checks go in after the agent is done, over anything it
    // wrote in their place, so editing a check cannot make it pass.
    if (task.checkDir) {
      const target = join(workdir, CHECK_DIR_NAME);
      rmSync(target, { recursive: true, force: true });
      cpSync(task.checkDir, target, { recursive: true });
    }
    // An interrupted run is left out of the results, so its check is not run.
    const check = hooks.isInterrupted?.()
      ? { code: null, stdout: '', stderr: 'interrupted\n', timedOut: false }
      : await runProcess(
          process.platform === 'win32' ? 'cmd.exe' : '/bin/sh',
          process.platform === 'win32'
            ? ['/d', '/s', '/c', task.check]
            : ['-c', task.check],
          { cwd: workdir, env: childEnv(config.env ?? process.env) },
          DEFAULTS.checkTimeoutSec * 1000,
          hooks.onSpawn,
        );
    writeFileSync(join(runDir, 'check.txt'), check.stdout + check.stderr);

    const result = extractResult(cli.stdout);
    const usage = normalizeUsage(result?.usage);
    const passed = check.code === 0 && !check.timedOut;
    let status = 'fail';
    if (hooks.isInterrupted?.()) status = 'interrupted';
    else if (passed) status = 'pass';
    else if (cli.timedOut) status = 'timeout';
    else if (!result) status = 'error';
    else if (isInfraError(result)) status = 'infra-error';
    return {
      task: task.id,
      model,
      variant: variant.name,
      rep,
      status,
      passed,
      cliExitCode: cli.code,
      cliTimedOut: cli.timedOut,
      checkExitCode: check.code,
      isError: result ? result.is_error === true : null,
      subtype: result?.subtype ?? null,
      usage,
      usageMissing: !result,
      estCostUsd: result ? estimateCostUsd(usage, config.prices[model]) : null,
      durationMs:
        typeof result?.duration_ms === 'number'
          ? result.duration_ms
          : cli.wallMs,
      wallMs: cli.wallMs,
      numTurns: typeof result?.num_turns === 'number' ? result.num_turns : null,
      outputDir: runDir,
      workdir: config.keepWorkdirs ? workdir : null,
    };
  } finally {
    if (!config.keepWorkdirs) rmSync(workdir, { recursive: true, force: true });
  }
}

/**
 * A run the provider or the gateway broke off, not one the model failed: the
 * CLI reports these as an API error in its result.
 */
export function isInfraError(result) {
  const message = result?.error?.message;
  return (
    result?.is_error === true &&
    typeof message === 'string' &&
    /^\[API Error\b/.test(message)
  );
}

const runKey = (r) =>
  `${r.task?.id ?? r.task}\u0000${r.model}\u0000${r.variant?.name ?? r.variant}\u0000${r.rep}`;

/** The runs of an earlier results.json worth keeping when resuming. */
export function loadFinishedRuns(dir) {
  const file = join(dir, 'results.json');
  if (!existsSync(file)) throw new Error(`--resume: no results.json in ${dir}`);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  return (data.runs ?? []).filter((r) => {
    if (['skipped', 'interrupted', 'infra-error'].includes(r.status)) {
      return false;
    }
    // Results written before infra errors had their own status: look again.
    const stdout = r.outputDir && join(r.outputDir, 'stdout.json');
    if (r.status === 'fail' && stdout && existsSync(stdout)) {
      return !isInfraError(extractResult(readFileSync(stdout, 'utf8')));
    }
    return true;
  });
}

function skipped({ task, model, variant, rep }) {
  return {
    task: task.id,
    model,
    variant: variant.name,
    rep,
    status: 'skipped',
    passed: false,
    cliExitCode: null,
    cliTimedOut: false,
    checkExitCode: null,
    isError: null,
    subtype: null,
    usage: normalizeUsage(undefined),
    usageMissing: false,
    estCostUsd: null,
    durationMs: null,
    wallMs: null,
    numTurns: null,
    outputDir: null,
    workdir: null,
  };
}

function killGroup(child, signal) {
  if (!child?.pid) return;
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // Already gone.
  }
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/** Runs the whole plan; returns the report data. Exported for the tests. */
export async function runEval(
  config,
  log = (line) => process.stderr.write(`${line}\n`),
) {
  const tasks = loadTasks(config.tasksDir, config.fixturesDir, config.only);
  const prices = loadPrices(config.pricesFile);
  for (const variant of config.variants) {
    if (variant.systemMd && !existsSync(variant.systemMd)) {
      throw new Error(`variant ${variant.name}: no file ${variant.systemMd}`);
    }
  }
  if (config.maxCostUsd !== undefined) {
    const unpriced = config.models.filter((model) => !prices[model]);
    if (unpriced.length > 0) {
      throw new Error(
        `--max-cost-usd needs a price for every model; missing in ${config.pricesFile}: ${unpriced.join(', ')}`,
      );
    }
  }
  const plan = planRuns(tasks, config.models, config.variants, config.reps);
  const outDir =
    config.out ?? config.resume ?? join(root, 'ops', 'harness-eval', stamp());
  log(
    `${plan.length} run(s): ${tasks.length} task(s) × ${config.models.length} model(s) × ${config.variants.length} variant(s) × ${config.reps} repetition(s)`,
  );
  if (config.dryRun) {
    for (const [i, run] of plan.entries()) {
      log(
        `  ${i + 1}. ${run.task.id} · ${run.model} · ${run.variant.name} · rep ${run.rep}`,
      );
    }
    return null;
  }
  if (!existsSync(config.cli)) {
    throw new Error(`no CLI bundle at ${config.cli}; run npm run bundle first`);
  }
  mkdirSync(outDir, { recursive: true });

  const meta = {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    cli: config.cli,
    models: config.models,
    variants: config.variants,
    tasks: tasks.map((t) => t.id),
    reps: config.reps,
    maxCostUsd: config.maxCostUsd,
    concurrency: config.concurrency ?? 1,
    extraArgs: redactArgs(config.extraArgs),
    home: config.home ?? null,
    estimatedSpendUsd: 0,
    stoppedReason: null,
  };
  const records = [];
  if (config.resume) {
    const finished = loadFinishedRuns(config.resume);
    const planned = new Set(plan.map(runKey));
    for (const r of finished.filter((r) => planned.has(runKey(r)))) {
      records.push(r);
      meta.estimatedSpendUsd += r.estCostUsd ?? r.imputedCostUsd ?? 0;
    }
    log(
      `Resuming: ${records.length} finished run(s) kept, ${plan.length - records.length} to go.`,
    );
  }
  const write = () => {
    const summary = summarize(records, config.variants, config.models);
    const data = { meta, summary, runs: records };
    writeFileSync(
      join(outDir, 'results.json'),
      `${JSON.stringify(data, null, 2)}\n`,
    );
    writeFileSync(join(outDir, 'report.md'), `${renderMarkdown(data)}\n`);
    return data;
  };

  const children = new Set();
  let signals = 0;
  const onSignal = (signal) => {
    signals += 1;
    if (signals > 1) {
      // A second signal means the user wants out now, children or not.
      write();
      for (const child of children) killGroup(child, 'SIGKILL');
      process.exit(130);
    }
    meta.stoppedReason = 'interrupted';
    log(
      `${signal}: cancelling the runs in flight, which are left out of the results; send it again to quit now.`,
    );
    for (const child of children) killGroup(child, 'SIGTERM');
  };
  const signalNames = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const name of signalNames) process.on(name, onSignal);

  const done = new Set(records.map(runKey));
  const queue = plan
    .map((run, index) => ({ run, index, attempt: 0 }))
    .filter(({ run }) => !done.has(runKey(run)));
  const concurrency = config.concurrency ?? 1;
  const inFlight = new Map();
  const capped = config.maxCostUsd !== undefined;
  // The dearest finished run of a model stands in for one still running, so
  // runs started in parallel cannot carry the spend past the cap together.
  const dearest = (model) => {
    const seen = records
      .filter((r) => r.model === model)
      .map((r) => r.estCostUsd ?? r.imputedCostUsd)
      .filter((c) => typeof c === 'number');
    return seen.length > 0 ? Math.max(...seen) : undefined;
  };
  const reserved = () =>
    [...inFlight.values()].reduce((sum, job) => sum + (job.reserve ?? 0), 0);

  const finish = (job, record) => {
    const { run, index } = job;
    const label = `${run.task.id} · ${run.model} · ${run.variant.name} · rep ${run.rep}`;
    if (record.usageMissing && capped) {
      // A run that ended without a result still spent tokens. Charge it as
      // the dearest run of that model so far; with none yet, nothing is
      // known, so stop rather than let the cap go blind.
      const cost = dearest(run.model);
      if (cost !== undefined) {
        record.imputedCostUsd = cost;
      } else if (!meta.stoppedReason) {
        meta.stoppedReason = `run ${index + 1} (${label}) ended without a usage report, so its cost is unknown and the cap cannot be enforced; ${queue.length} run(s) not started`;
        log(`Stopped: ${meta.stoppedReason}.`);
      }
    }
    if (record.status === 'infra-error' && job.attempt === 0) {
      record.retried = true;
      queue.unshift({ run, index, attempt: 1 });
    }
    records.push(record);
    meta.estimatedSpendUsd += record.estCostUsd ?? record.imputedCostUsd ?? 0;
    log(
      `[${index + 1}/${plan.length}] ${label}: ${record.status}${record.retried ? ' (retrying once)' : ''} (${fmt.sec(record.durationMs)}s, ${fmt.int(record.usage.input)} in / ${fmt.int(record.usage.output)} out, ${fmt.usd(record.estCostUsd)})`,
    );
    write();
  };

  const start = (job) => {
    const { run, index } = job;
    const runDir = join(
      outDir,
      'runs',
      `${String(index + 1).padStart(3, '0')}-${run.task.id}-${safeName(run.model)}-${safeName(run.variant.name)}-${run.rep}${job.attempt > 0 ? `-retry${job.attempt}` : ''}`,
    );
    const runChildren = new Set();
    const promise = runOne(run, runConfig, runDir, {
      onSpawn: (child) => {
        runChildren.add(child);
        children.add(child);
      },
      isInterrupted: () => meta.stoppedReason === 'interrupted',
    }).then((record) => {
      for (const child of runChildren) children.delete(child);
      inFlight.delete(job);
      finish(job, record);
    });
    job.promise = promise;
    inFlight.set(job, job);
  };

  const runConfig = { ...config, prices };
  try {
    while (queue.length > 0 || inFlight.size > 0) {
      const waitForOne = () =>
        Promise.race([...inFlight.values()].map((job) => job.promise));
      if (queue.length === 0 || meta.stoppedReason) {
        if (meta.stoppedReason) {
          for (const { run } of queue.splice(0)) records.push(skipped(run));
        }
        if (inFlight.size > 0) await waitForOne();
        continue;
      }
      if (inFlight.size >= concurrency) {
        await waitForOne();
        continue;
      }
      const job = queue[0];
      const estimate = dearest(job.run.model);
      if (inFlight.size > 0) {
        // Parallel runs need a cost to reserve: until a model has finished a
        // run, it runs alone.
        if (
          estimate === undefined ||
          (capped &&
            meta.estimatedSpendUsd + reserved() + estimate >= config.maxCostUsd)
        ) {
          await waitForOne();
          continue;
        }
      } else if (capped && meta.estimatedSpendUsd >= config.maxCostUsd) {
        meta.stoppedReason = `estimated spend ${fmt.usd(meta.estimatedSpendUsd)} reached the cap of ${fmt.usd(config.maxCostUsd)}; ${queue.length} run(s) not started`;
        log(`Stopped: ${meta.stoppedReason}.`);
        continue;
      }
      queue.shift();
      job.reserve = estimate ?? 0;
      start(job);
    }
  } finally {
    for (const name of signalNames) process.off(name, onSignal);
  }
  meta.finishedAt = new Date().toISOString();
  const data = write();
  return { ...data, outDir };
}

/** CLI arguments as they go into the report: secret values masked. */
export function redactArgs(args) {
  const secret = /key|token|secret|password/i;
  return args.map((arg, i) => {
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq !== -1 && secret.test(arg.slice(0, eq))) {
      return `${arg.slice(0, eq)}=***`;
    }
    const previous = args[i - 1];
    return previous?.startsWith('--') &&
      !previous.includes('=') &&
      secret.test(previous)
      ? '***'
      : arg;
  });
}

function safeName(value) {
  return value.replace(/[^A-Za-z0-9._-]+/g, '_');
}

async function main() {
  let config;
  try {
    config = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${USAGE}\n`);
    return 2;
  }
  if (config.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  try {
    const data = await runEval(config);
    if (data) {
      process.stdout.write(`${renderMarkdown(data)}\n`);
      process.stderr.write(`Results in ${data.outDir}\n`);
      if (data.meta.stoppedReason === 'interrupted') return 130;
    }
    return 0;
  } catch (error) {
    process.stderr.write(`harness-eval: ${error.message}\n`);
    return 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.exitCode = await main();
}
