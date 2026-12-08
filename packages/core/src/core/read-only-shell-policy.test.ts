/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Config } from '../config/config.js';
import { ToolNames } from '../tools/tool-names.js';
import { stampReadOnlyShellPolicy } from '../tools/agent/agent.js';
import { evaluateReadOnlyShellPolicy } from './read-only-shell-policy.js';

const workspace = mkdtempSync(path.join(tmpdir(), 'read-only-shell-'));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

function configWith(policy: 'read-only' | undefined): Config {
  return {
    getShellPolicy: () => policy,
    getTargetDir: () => workspace,
  } as unknown as Config;
}

const evaluate = (
  command: string,
  policy: 'read-only' | 'none' = 'read-only',
  toolName: string = ToolNames.SHELL,
) =>
  evaluateReadOnlyShellPolicy({
    config: configWith(policy === 'none' ? undefined : policy),
    toolName,
    params: { command },
  });

describe('evaluateReadOnlyShellPolicy', () => {
  it('lets read-only commands and pipelines through', async () => {
    expect(await evaluate('ls -la')).toBeUndefined();
    expect(await evaluate('git log --oneline | head -5')).toBeUndefined();
    expect(await evaluate('grep -rn foo src | wc -l')).toBeUndefined();
  });

  it('refuses commands that write', async () => {
    for (const command of [
      'rm -rf build',
      'echo hi > notes.txt',
      'touch new-file',
      'git commit -m wip',
    ]) {
      expect(await evaluate(command)).toMatch(
        /read-only, so the shell command was not run: it changes files/,
      );
    }
  });

  it('refuses a command it cannot classify, since no one can approve it', async () => {
    expect(await evaluate('')).toMatch(/could not be shown to be read-only/);
  });

  it('checks monitor commands too', async () => {
    expect(
      await evaluate('rm -rf build', 'read-only', ToolNames.MONITOR),
    ).toBeDefined();
  });

  it('does nothing without the policy or for other tools', async () => {
    expect(await evaluate('rm -rf build', 'none')).toBeUndefined();
    expect(
      await evaluate('rm -rf build', 'read-only', ToolNames.READ_FILE),
    ).toBeUndefined();
  });
});

describe('stampReadOnlyShellPolicy', () => {
  it('stamps the policy only for an agent that asks for it', () => {
    const base = { getShellPolicy: () => undefined };
    const readOnly = Object.create(base) as Config;
    const other = Object.create(base) as Config;

    stampReadOnlyShellPolicy(readOnly, { readOnlyShell: true });
    stampReadOnlyShellPolicy(other, {});

    expect(readOnly.getShellPolicy()).toBe('read-only');
    expect(other.getShellPolicy()).toBeUndefined();
    expect(base.getShellPolicy()).toBeUndefined();
  });
});
