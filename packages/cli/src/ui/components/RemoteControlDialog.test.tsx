/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it, vi } from 'vitest';
import { LoadedSettings } from '../../config/settings.js';
import { RemoteControllerContext } from '../../remote/RemoteControllerContext.js';
import type { RemoteController } from '../../remote/remote-controller.js';
import { renderWithProviders } from '../../test-utils/render.js';
import { RemoteControlDialog } from './RemoteControlDialog.js';

const consented = new LoadedSettings(
  { path: '', settings: {}, originalSettings: {} },
  { path: '', settings: {}, originalSettings: {} },
  {
    path: '',
    settings: { remote: { consented: true } },
    originalSettings: { remote: { consented: true } },
  },
  { path: '', settings: {}, originalSettings: {} },
  true,
  new Set(),
);

function fakeRemote(knownName: string | undefined) {
  const start = vi.fn(async () => ({
    status: 'failed' as const,
    message: 'stopped by the test',
  }));
  const remote = {
    status: () => ({ active: false, name: 'x', snapshot: null }),
    knownName: () => knownName,
    fallbackName: () => 'desk-sess',
    start,
    stop: vi.fn(async () => {}),
    onEvent: () => () => {},
  } as unknown as RemoteController;
  return { remote, start };
}

function renderDialog(remote: RemoteController) {
  return renderWithProviders(
    <RemoteControllerContext.Provider value={remote}>
      <RemoteControlDialog onClose={() => {}} width={80} />
    </RemoteControllerContext.Provider>,
    { settings: consented },
  );
}

describe('RemoteControlDialog', () => {
  it('asks for a name when the session has none, and starts with the answer', async () => {
    const { remote, start } = fakeRemote(undefined);
    const { lastFrame, stdin } = renderDialog(remote);

    expect(lastFrame()).toContain('This session has no name yet');
    expect(lastFrame()).toContain('desk-sess');
    expect(start).not.toHaveBeenCalled();

    stdin.write('Gateway login');
    await vi.waitFor(() => expect(lastFrame()).toContain('Gateway login'));
    stdin.write('\r');
    await vi.waitFor(() =>
      expect(start).toHaveBeenCalledWith({
        name: 'Gateway login',
        answer: true,
      }),
    );
  });

  it('starts at once under the name the session already has', async () => {
    const { remote, start } = fakeRemote('Fix the login flow');
    const { lastFrame } = renderDialog(remote);

    await vi.waitFor(() => expect(start).toHaveBeenCalledWith(undefined));
    expect(lastFrame()).not.toContain('This session has no name yet');
  });
});
