/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { beforeEach, expect, it, vi } from 'vitest';
import {
  AgentSessionCapacityError,
  runAgentSessionForeground,
} from './foreground-runner.js';

const mocks = vi.hoisted(() => ({
  ensure: vi.fn(),
  readSupervisor: vi.fn(),
  call: vi.fn(),
  attach: vi.fn(),
  watch: vi.fn(),
  canRunPicker: vi.fn(),
  runPicker: vi.fn(),
}));

vi.mock('./capacity-picker.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./capacity-picker.js')>()),
  canRunCapacityPicker: mocks.canRunPicker,
  runCapacityPicker: mocks.runPicker,
}));
vi.mock('../i18n/index.js', () => ({
  initializeI18n: async () => {},
  resolveLanguageSetting: (language?: string) => language ?? 'auto',
  t: (key: string, params?: Record<string, string>) =>
    key.replace(
      /\{\{(\w+)\}\}/g,
      (match, name: string) => params?.[name] ?? match,
    ),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.canRunPicker.mockReturnValue(true);
});

vi.mock('./supervisor-runner.js', () => ({
  ensureAgentViewSupervisor: mocks.ensure,
}));
vi.mock('./supervisor-store.js', () => ({
  readAgentViewSupervisor: mocks.readSupervisor,
}));
vi.mock('./supervisor-client.js', () => ({
  callAgentViewSupervisor: mocks.call,
  attachAgentViewSupervisorTerminal: mocks.attach,
  watchAgentViewOwner: mocks.watch,
}));

it('starts an empty managed worker and attaches it without a model request', async () => {
  const peek = vi
    .fn()
    .mockResolvedValueOnce({
      state: {
        sessionState: 'starting',
        processState: 'starting',
        ownership: 'managed',
      },
    })
    .mockResolvedValueOnce({
      state: {
        sessionState: 'idle',
        processState: 'alive',
        ownership: 'managed',
      },
    })
    .mockResolvedValueOnce({
      state: {
        sessionState: 'idle',
        processState: 'alive',
        ownership: 'managed',
      },
    })
    .mockResolvedValueOnce({
      state: {
        sessionState: 'idle',
        processState: 'exited',
        attachState: 'detached',
      },
    });
  mocks.ensure.mockResolvedValue({
    socketPath: 'socket',
    peek,
    subscribe: changingAfterEachPeek(peek),
  });
  mocks.readSupervisor.mockResolvedValue({ authToken: 'secret' });
  mocks.call.mockResolvedValue({ sessionId: 'session-1' });
  const dispose = vi.fn();
  const snapshotsAtAttach: number[] = [];
  mocks.watch.mockResolvedValue({ dispose });
  mocks.attach.mockImplementation(
    async (
      _socket: string,
      _id: string,
      options: { onAttached(): void; detachSignal: AbortSignal },
    ) => {
      snapshotsAtAttach.push(peek.mock.calls.length);
      options.onAttached();
      return new Promise((resolve) =>
        options.detachSignal.addEventListener(
          'abort',
          () => resolve({ reason: 'detached' }),
          { once: true },
        ),
      );
    },
  );

  const onReady = vi.fn();
  await runAgentSessionForeground(onReady, { approvalMode: 'yolo' });

  expect(mocks.call).toHaveBeenCalledWith(
    'socket',
    'dispatch',
    {
      cwd: process.cwd(),
      interactive: true,
      ownerId: expect.any(String),
      approvalMode: 'yolo',
    },
    { authToken: 'secret', timeoutMs: 30_000 },
  );
  expect(mocks.attach).toHaveBeenCalledOnce();
  expect(snapshotsAtAttach).toEqual([1]);
  expect(onReady).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledOnce();
});

it('stops its new worker when startup fails before terminal attachment', async () => {
  const stop = vi.fn().mockResolvedValue(undefined);
  mocks.ensure.mockResolvedValueOnce({
    socketPath: 'socket',
    peek: vi.fn().mockResolvedValue({
      state: { sessionState: 'failed', processState: 'exited' },
    }),
    subscribe: () => ({ dispose: () => {} }),
    stop,
  });
  mocks.readSupervisor.mockResolvedValueOnce({ authToken: 'secret' });
  mocks.call.mockResolvedValueOnce({ sessionId: 'failed-session' });
  const dispose = vi.fn();
  mocks.watch.mockResolvedValueOnce({ dispose });

  await expect(runAgentSessionForeground()).rejects.toThrow('unavailable');
  expect(stop).toHaveBeenCalledWith('failed-session');
  expect(dispose).toHaveBeenCalledOnce();
});

const alive = {
  state: { sessionState: 'idle', processState: 'alive', ownership: 'managed' },
};
const exited = {
  state: {
    sessionState: 'idle',
    processState: 'exited',
    attachState: 'detached',
  },
};

it('sends no reads while the session is idle and ends with its terminal stream', async () => {
  const peek = vi.fn().mockResolvedValue(alive);
  mocks.ensure.mockResolvedValueOnce({
    socketPath: 'socket',
    peek,
    subscribe: () => ({ dispose: () => {} }),
  });
  mocks.readSupervisor.mockResolvedValueOnce({ authToken: 'secret' });
  mocks.call.mockResolvedValueOnce({ sessionId: 'session-1' });
  mocks.watch.mockResolvedValueOnce({ dispose: vi.fn() });
  let endStream = () => {};
  mocks.attach.mockImplementationOnce(
    async (_socket: string, _id: string, options: { onAttached(): void }) => {
      options.onAttached();
      return new Promise((resolve) => {
        endStream = () => resolve({ reason: 'stdin-ended' });
      });
    },
  );

  const run = runAgentSessionForeground();
  await new Promise((resolve) => setTimeout(resolve, 100));
  // One read to attach, one for the change pending at start; none after.
  expect(peek).toHaveBeenCalledTimes(2);
  endStream();
  await expect(run).resolves.toBe('managed');
});

it('keeps the session when a read times out', async () => {
  const peek = vi
    .fn()
    .mockResolvedValueOnce(alive)
    .mockRejectedValueOnce(
      Object.assign(
        new Error('Timed out waiting for Agent View supervisor response.'),
        { code: 'timeout' },
      ),
    )
    .mockResolvedValue(exited);
  mocks.ensure.mockResolvedValueOnce({
    socketPath: 'socket',
    peek,
    subscribe: changingAfterEachPeek(peek),
  });
  mocks.readSupervisor.mockResolvedValueOnce({ authToken: 'secret' });
  mocks.call.mockResolvedValueOnce({ sessionId: 'session-1' });
  mocks.watch.mockResolvedValueOnce({ dispose: vi.fn() });
  mocks.attach.mockImplementationOnce(
    async (
      _socket: string,
      _id: string,
      options: { onAttached(): void; detachSignal: AbortSignal },
    ) => {
      options.onAttached();
      return new Promise((resolve) =>
        options.detachSignal.addEventListener(
          'abort',
          () => resolve({ reason: 'detached' }),
          { once: true },
        ),
      );
    },
  );

  await expect(runAgentSessionForeground()).resolves.toBe('managed');
  expect(peek.mock.calls.length).toBeGreaterThanOrEqual(3);
});

/** A supervisor that announces a change after every read of a session. */
function changingAfterEachPeek(peek: ReturnType<typeof vi.fn>) {
  return (onEvent: () => void) => {
    let calls = 0;
    const announce = () => {
      if (peek.mock.calls.length > calls) {
        calls = peek.mock.calls.length;
        setTimeout(onEvent, 0);
      }
    };
    const timer = setInterval(announce, 5);
    return { dispose: () => clearInterval(timer) };
  };
}

function capacityError() {
  return Object.assign(
    new Error('Agent session capacity reached (3 managed workers).'),
    { code: 'capacity_reached' },
  );
}

const residentList = [
  {
    sessionId: 'old',
    state: {
      sessionId: 'old',
      ownership: 'managed',
      sessionState: 'idle',
      processState: 'alive',
      attachState: 'attached',
      projectCwd: '/work',
      activeCwd: '/work',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    rosterEntry: { displayName: 'Old task' },
  },
];

function capacitySupervisor(peek = vi.fn()) {
  const supervisor = {
    socketPath: 'socket',
    peek,
    subscribe: changingAfterEachPeek(peek),
    list: vi.fn().mockResolvedValue(residentList),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  mocks.ensure.mockResolvedValue(supervisor);
  mocks.readSupervisor.mockResolvedValue({ authToken: 'secret' });
  return supervisor;
}

it('closes the chosen session at capacity and dispatches again', async () => {
  const sessionSnapshots = [
    { state: { processState: 'starting', ownership: 'managed' } },
    { state: { processState: 'alive', ownership: 'managed' } },
    { state: { processState: 'exited' } },
  ];
  const oldSnapshots = [
    { state: { processState: 'alive', sessionState: 'stopped' } },
    { state: { processState: 'exited', sessionState: 'stopped' } },
  ];
  const peek = vi.fn(async (id: string) =>
    id === 'old'
      ? (oldSnapshots.shift() ?? { state: { processState: 'exited' } })
      : (sessionSnapshots.shift() ?? { state: { processState: 'exited' } }),
  );
  const supervisor = capacitySupervisor(peek);
  mocks.call
    .mockRejectedValueOnce(capacityError())
    .mockResolvedValueOnce({ sessionId: 'session-1' });
  const dispose = vi.fn();
  mocks.watch.mockResolvedValue({ dispose });
  mocks.runPicker.mockResolvedValueOnce({
    kind: 'stop',
    sessionId: 'old',
    title: 'Old task',
  });
  mocks.attach.mockImplementation(
    async (
      _socket: string,
      _id: string,
      options: { onAttached(): void; detachSignal: AbortSignal },
    ) => {
      options.onAttached();
      return new Promise((resolve) =>
        options.detachSignal.addEventListener(
          'abort',
          () => resolve({ reason: 'detached' }),
          { once: true },
        ),
      );
    },
  );
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  try {
    await expect(runAgentSessionForeground()).resolves.toBe('managed');
  } finally {
    stderr.mockRestore();
  }

  expect(mocks.runPicker).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        sessionId: 'old',
        title: 'Old task',
        openElsewhere: true,
      }),
    ],
    expect.objectContaining({ allowDirect: true, limit: 3 }),
  );
  expect(supervisor.stop).toHaveBeenCalledWith('old');
  expect(peek).toHaveBeenCalledWith('old');
  expect(mocks.call).toHaveBeenCalledTimes(2);
  // The retry runs under a fresh owner lease; both leases are released.
  expect(mocks.watch).toHaveBeenCalledTimes(2);
  const owners = mocks.call.mock.calls.map(
    (call) => (call[2] as { ownerId: string }).ownerId,
  );
  expect(owners[0]).not.toBe(owners[1]);
  expect(mocks.watch.mock.calls[1]?.[1]).toBe(owners[1]);
  expect(dispose).toHaveBeenCalledTimes(2);
});

it('reports a failed retry instead of falling back to a direct session', async () => {
  const peek = vi.fn().mockResolvedValue({ state: { processState: 'exited' } });
  capacitySupervisor(peek);
  mocks.call
    .mockRejectedValueOnce(capacityError())
    .mockRejectedValueOnce(new Error('Foreground owner is disconnected.'));
  mocks.watch.mockResolvedValue({ dispose: vi.fn() });
  mocks.runPicker.mockResolvedValueOnce({
    kind: 'stop',
    sessionId: 'old',
    title: 'Old task',
  });
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  try {
    const error = await runAgentSessionForeground().catch((caught) => caught);
    expect(error).toBeInstanceOf(AgentSessionCapacityError);
    expect((error as Error).message).toContain('owner is disconnected');
  } finally {
    stderr.mockRestore();
  }
});

it('retries once without asking when no session holds a slot anymore', async () => {
  const supervisor = capacitySupervisor();
  supervisor.list.mockResolvedValue([]);
  mocks.call
    .mockRejectedValueOnce(capacityError())
    .mockRejectedValueOnce(capacityError());
  mocks.watch.mockResolvedValue({ dispose: vi.fn() });
  mocks.runPicker.mockResolvedValueOnce({ kind: 'cancel' });

  await expect(runAgentSessionForeground()).rejects.toBeInstanceOf(
    AgentSessionCapacityError,
  );
  expect(mocks.call).toHaveBeenCalledTimes(2);
  expect(mocks.runPicker).toHaveBeenCalledOnce();
});

it('returns a direct session only when the user picks it', async () => {
  const supervisor = capacitySupervisor();
  mocks.call.mockRejectedValueOnce(capacityError());
  const dispose = vi.fn();
  mocks.watch.mockResolvedValue({ dispose });
  mocks.runPicker.mockResolvedValueOnce({ kind: 'direct' });

  await expect(runAgentSessionForeground()).resolves.toBe('direct');
  expect(supervisor.stop).not.toHaveBeenCalled();
  expect(mocks.call).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledOnce();
});

it('does not offer a direct session when the caller cannot start one', async () => {
  capacitySupervisor();
  mocks.call.mockRejectedValueOnce(capacityError());
  mocks.watch.mockResolvedValue({ dispose: vi.fn() });
  mocks.runPicker.mockResolvedValueOnce({ kind: 'cancel' });

  await expect(
    runAgentSessionForeground(() => {}, { allowDirect: false }),
  ).rejects.toBeInstanceOf(AgentSessionCapacityError);
  expect(mocks.runPicker).toHaveBeenCalledWith(
    expect.any(Array),
    expect.objectContaining({ allowDirect: false }),
  );
  expect(mocks.call).toHaveBeenCalledWith(
    'socket',
    'dispatch',
    expect.not.objectContaining({ allowDirect: expect.anything() }),
    expect.anything(),
  );
});

it('rejects with a clear capacity message when the user cancels', async () => {
  const supervisor = capacitySupervisor();
  mocks.call.mockRejectedValueOnce(capacityError());
  const dispose = vi.fn();
  mocks.watch.mockResolvedValue({ dispose });
  mocks.runPicker.mockResolvedValueOnce({ kind: 'cancel' });

  const error = await runAgentSessionForeground().catch((caught) => caught);
  expect(error).toBeInstanceOf(AgentSessionCapacityError);
  expect(error).toMatchObject({ code: 'capacity_reached' });
  expect((error as Error).message).toContain('limit of 3 managed sessions');
  expect((error as Error).message).toContain('O1CODE_MAX_MANAGED_SESSIONS');
  expect(supervisor.stop).not.toHaveBeenCalled();
  expect(dispose).toHaveBeenCalledOnce();
});

it('rejects without a picker when the terminal is not interactive', async () => {
  capacitySupervisor();
  mocks.call.mockRejectedValueOnce(capacityError());
  mocks.watch.mockResolvedValue({ dispose: vi.fn() });
  mocks.canRunPicker.mockReturnValue(false);

  await expect(runAgentSessionForeground()).rejects.toBeInstanceOf(
    AgentSessionCapacityError,
  );
  expect(mocks.runPicker).not.toHaveBeenCalled();
});
