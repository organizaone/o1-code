/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentSessionRow } from './session-catalog.js';

const mocks = vi.hoisted(() => ({
  removeSession: vi.fn<(sessionId: string) => Promise<boolean>>(),
  serviceCwds: [] as string[],
  initialize: vi.fn<() => Promise<void>>(),
  purge: vi.fn<(ids: readonly string[]) => Promise<boolean>>(),
  storageCwds: [] as string[],
  queueGatewayDeletion: vi.fn<(sessionId: string) => Promise<void>>(),
}));

vi.mock(
  '@organizaone/o1-code-core/tools/artifact/gateway-deletions.js',
  () => ({
    queueGatewayArtifactDeletion: (sessionId: string) =>
      mocks.queueGatewayDeletion(sessionId),
  }),
);

vi.mock('@organizaone/o1-code-core/services/sessionService.js', () => ({
  SessionService: class {
    constructor(cwd: string) {
      mocks.serviceCwds.push(cwd);
    }
    removeSession(sessionId: string) {
      return mocks.removeSession(sessionId);
    }
  },
}));
vi.mock('@organizaone/o1-code-core/config/storage.js', () => ({
  Storage: class {
    constructor(cwd: string) {
      mocks.storageCwds.push(cwd);
    }
  },
}));
vi.mock('@organizaone/o1-code-core/core/logger.js', () => ({
  Logger: class {
    initialize() {
      return mocks.initialize();
    }
    removeSessionsMessages(ids: readonly string[]) {
      return mocks.purge(ids);
    }
  },
}));

const { agentSessionDeleteRefusal, deleteAgentSession } = await import(
  './session-delete.js'
);

function row(overrides: Partial<AgentSessionRow> = {}): AgentSessionRow {
  return {
    sessionId: 'session-a',
    workspace: '/work/project',
    title: 'Fix the parser',
    status: 'inactive',
    updatedAt: 0,
    current: false,
    switchable: true,
    source: 'saved',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.serviceCwds.length = 0;
  mocks.storageCwds.length = 0;
  mocks.removeSession.mockResolvedValue(true);
  mocks.initialize.mockResolvedValue();
  mocks.purge.mockResolvedValue(true);
  mocks.queueGatewayDeletion.mockResolvedValue();
});

describe('agentSessionDeleteRefusal', () => {
  it('refuses the current session', () => {
    expect(agentSessionDeleteRefusal(row({ current: true }))).toBe('current');
  });

  it('refuses a session held by a terminal outside the supervisor', () => {
    expect(
      agentSessionDeleteRefusal(row({ source: 'direct', status: 'unknown' })),
    ).toBe('elsewhere');
  });

  it('refuses a managed session whose state is changing', () => {
    expect(
      agentSessionDeleteRefusal(row({ source: 'live', status: 'unknown' })),
    ).toBe('busy');
  });

  it('allows saved, idle, working and failed sessions', () => {
    for (const status of ['inactive', 'idle', 'working', 'failed'] as const) {
      expect(
        agentSessionDeleteRefusal(row({ source: 'live', status })),
      ).toBeUndefined();
    }
    expect(agentSessionDeleteRefusal(row())).toBeUndefined();
  });
});

describe('deleteAgentSession', () => {
  it('deletes a saved transcript and its prompts without the supervisor', async () => {
    const removeManaged = vi.fn();
    await expect(deleteAgentSession(row(), { removeManaged })).resolves.toBe(
      true,
    );
    expect(removeManaged).not.toHaveBeenCalled();
    expect(mocks.serviceCwds).toEqual(['/work/project']);
    expect(mocks.removeSession).toHaveBeenCalledWith('session-a');
    expect(mocks.storageCwds).toEqual(['/work/project']);
    expect(mocks.purge).toHaveBeenCalledWith(['session-a']);
  });

  it('closes a managed session before removing its transcript', async () => {
    const order: string[] = [];
    const removeManaged = vi.fn(async () => {
      order.push('supervisor');
    });
    mocks.removeSession.mockImplementation(async () => {
      order.push('transcript');
      return true;
    });
    await deleteAgentSession(row({ source: 'live', status: 'idle' }), {
      removeManaged,
    });
    expect(removeManaged).toHaveBeenCalledWith('session-a');
    expect(order).toEqual(['supervisor', 'transcript']);
  });

  it('keeps the transcript when the supervisor cannot close the session', async () => {
    const removeManaged = vi.fn(async () => {
      throw new Error('supervisor down');
    });
    await expect(
      deleteAgentSession(row({ source: 'live', status: 'working' }), {
        removeManaged,
      }),
    ).rejects.toThrow('supervisor down');
    expect(mocks.removeSession).not.toHaveBeenCalled();
  });

  it('deletes from the store the session was listed in', async () => {
    await deleteAgentSession(
      row({
        workspace: '/work/project/.o1-code/worktrees/fix',
        storageWorkspace: '/work/project',
      }),
      { removeManaged: vi.fn() },
    );
    expect(mocks.serviceCwds).toEqual(['/work/project']);
    expect(mocks.storageCwds).toEqual(['/work/project']);
  });

  it('reports a closed live session whose transcript was not found', async () => {
    mocks.removeSession.mockResolvedValue(false);
    await expect(
      deleteAgentSession(
        row({
          source: 'live',
          status: 'idle',
          transcriptPath: '/store/a.jsonl',
        }),
        { removeManaged: vi.fn(async () => undefined) },
      ),
    ).resolves.toBe(false);
  });

  it('reports a live session without a transcript as deleted', async () => {
    mocks.removeSession.mockResolvedValue(false);
    await expect(
      deleteAgentSession(row({ source: 'live', status: 'idle' }), {
        removeManaged: vi.fn(async () => undefined),
      }),
    ).resolves.toBe(true);
    expect(mocks.purge).not.toHaveBeenCalled();
  });

  it('reports a saved session that is already gone', async () => {
    mocks.removeSession.mockResolvedValue(false);
    await expect(
      deleteAgentSession(row(), { removeManaged: vi.fn() }),
    ).resolves.toBe(false);
  });

  it('does not fail the deletion when the prompt history cannot be purged', async () => {
    mocks.purge.mockRejectedValue(new Error('disk full'));
    await expect(
      deleteAgentSession(row(), { removeManaged: vi.fn() }),
    ).resolves.toBe(true);
  });

  it('refuses a row the panel must not delete', async () => {
    const removeManaged = vi.fn();
    await expect(
      deleteAgentSession(row({ current: true }), { removeManaged }),
    ).rejects.toThrow(/cannot be deleted/);
    expect(removeManaged).not.toHaveBeenCalled();
    expect(mocks.removeSession).not.toHaveBeenCalled();
  });
});

describe('deleteAgentSession and gateway artifacts', () => {
  it('queues the gateway deletion of a removed session', async () => {
    await deleteAgentSession(row(), { removeManaged: vi.fn() });
    expect(mocks.queueGatewayDeletion).toHaveBeenCalledWith('session-a');
  });

  it('queues nothing when the transcript was not found', async () => {
    mocks.removeSession.mockResolvedValue(false);
    await deleteAgentSession(row(), { removeManaged: vi.fn() });
    expect(mocks.queueGatewayDeletion).not.toHaveBeenCalled();
  });
});
