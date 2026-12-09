/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

// Runs the harness eval end to end against the fake OpenAI server, so the
// pipeline (CLI, checks, usage, report) can be exercised without spending a
// token. The fake model only answers in text, so every check fails; the
// point is the table. Usage: npx tsx integration-tests/harness-eval/fake-server-run.ts [runner options]

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeOpenAIServer } from '../fake-openai-server.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const server = await startFakeOpenAIServer(({ body }) => {
  if (body['stream'] !== true) return { content: '{"selected_memories":[]}' };
  return {
    content: 'I looked at the project but will not change anything.',
    usage: {
      prompt_tokens: 12000,
      completion_tokens: 300,
      total_tokens: 12300,
      prompt_tokens_details: { cached_tokens: 8000 },
    },
  };
});
const home = mkdtempSync(join(tmpdir(), 'harness-eval-home-'));

try {
  const code = await new Promise<number | null>((resolveExit) => {
    const child = spawn(
      process.execPath,
      [
        join(root, 'scripts', 'o1', 'harness-eval.mjs'),
        '--models',
        'fake-model',
        '--reps',
        '1',
        '--home',
        home,
        ...process.argv.slice(2),
        '--',
        // Explicit flags outrank the user's settings, so the run cannot
        // reach a real endpoint configured there.
        '--auth-type',
        'openai',
        '--openai-base-url',
        server.baseUrl,
        '--openai-api-key',
        'fake-key',
      ],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          NO_PROXY: '127.0.0.1,localhost',
          no_proxy: '127.0.0.1,localhost',
        },
      },
    );
    child.on('close', resolveExit);
  });
  process.stderr.write(
    `fake server answered ${server.requests.length} request(s)\n`,
  );
  process.exitCode = code ?? 1;
} finally {
  await server.close();
  rmSync(home, { recursive: true, force: true });
}
