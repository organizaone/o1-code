/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import {
  dialogReplacesTranscript,
  type TranscriptDialogState,
} from './transcript-dialogs.js';

const closed = {
  auth: {},
} as unknown as TranscriptDialogState;

describe('dialogReplacesTranscript', () => {
  it('is false with no dialog open', () => {
    expect(dialogReplacesTranscript(closed)).toBe(false);
  });

  it.each([
    'isModelDialogOpen',
    'isResumeDialogOpen',
    'isDeleteDialogOpen',
    'isSettingsDialogOpen',
  ] as const)('is true while %s', (flag) => {
    expect(dialogReplacesTranscript({ ...closed, [flag]: true })).toBe(true);
  });

  it('is true while the application update dialog shows', () => {
    expect(
      dialogReplacesTranscript({
        ...closed,
        applicationUpdate: {
          visible: true,
        } as TranscriptDialogState['applicationUpdate'],
      }),
    ).toBe(true);
  });

  it('is true while authentication is in progress', () => {
    expect(
      dialogReplacesTranscript({
        ...closed,
        auth: { isAuthenticating: true } as TranscriptDialogState['auth'],
      }),
    ).toBe(true);
  });
});
