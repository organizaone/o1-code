/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import { getFixedHeaderHeight } from '../components/Header.js';
import { getDialogHeight, type DialogHeightState } from './dialog-height.js';

const base = {
  terminalHeight: 30,
  terminalWidth: 80,
  staticExtraHeight: 3,
  useTerminalBuffer: true,
  ctrlCPressedOnce: false,
  ctrlDPressedOnce: false,
  auth: {},
} as unknown as DialogHeightState;
const header = getFixedHeaderHeight(80);

describe('getDialogHeight', () => {
  it('gives a dialog that replaces the transcript every row under the header', () => {
    expect(getDialogHeight({ ...base, isModelDialogOpen: true })).toBe(
      30 - header,
    );
  });

  it('leaves the exit warnings their rows', () => {
    expect(
      getDialogHeight({
        ...base,
        isModelDialogOpen: true,
        ctrlCPressedOnce: true,
      }),
    ).toBe(30 - header - 2);
  });

  it('keeps the inline reservation for a dialog shown with the transcript', () => {
    expect(getDialogHeight(base)).toBe(30 - 3 - 2 - header);
  });

  it('keeps the inline reservation outside full-screen mode', () => {
    expect(
      getDialogHeight({
        ...base,
        useTerminalBuffer: false,
        isModelDialogOpen: true,
      }),
    ).toBe(30 - 3 - 2);
  });

  it('gives a compact update prompt the rows its actions need', () => {
    expect(
      getDialogHeight({
        ...base,
        useTerminalBuffer: false,
        terminalHeight: 8,
        applicationUpdate: {
          visible: true,
        } as DialogHeightState['applicationUpdate'],
      }),
    ).toBe(8);
  });
});
