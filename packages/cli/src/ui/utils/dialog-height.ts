/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { UIState } from '../contexts/UIStateContext.js';
import { getFixedHeaderHeight } from '../components/Header.js';
import {
  getApplicationUpdateDialogMaxHeight,
  getDialogBudget,
  getExitWarningHeight,
} from './layoutUtils.js';
import {
  dialogReplacesTranscript,
  type TranscriptDialogState,
} from './transcript-dialogs.js';

export type DialogHeightState = TranscriptDialogState &
  Pick<
    UIState,
    | 'terminalHeight'
    | 'terminalWidth'
    | 'staticExtraHeight'
    | 'useTerminalBuffer'
    | 'ctrlCPressedOnce'
    | 'ctrlDPressedOnce'
  >;

/**
 * The rows a dialog in the input/control area may take. Every place that
 * sizes a dialog, the layout's box and the dialogs drawn in it, reads this
 * one number so they cannot drift apart.
 *
 * Full-screen mode pins the header; a dialog that takes the conversation's
 * place there gets every row under it but the exit warnings, any other keeps
 * the inline reservation. A compact update prompt is never left without room
 * for its actions.
 */
export const getDialogHeight = (state: DialogHeightState): number => {
  const { budget, compactUpdate } = measure(state);
  return compactUpdate ?? budget;
};

/**
 * Whether the update prompt only fits by taking the transcript's rows, so a
 * layout drops the transcript and its chrome while it shows.
 */
export const isCompactApplicationUpdate = (state: DialogHeightState): boolean =>
  measure(state).compactUpdate !== undefined;

function measure(state: DialogHeightState): {
  budget: number;
  compactUpdate: number | undefined;
} {
  const pinnedHeaderHeight = state.useTerminalBuffer
    ? getFixedHeaderHeight(state.terminalWidth)
    : 0;
  const exitWarningHeight = getExitWarningHeight(
    state.ctrlCPressedOnce,
    state.ctrlDPressedOnce,
  );
  const budget = getDialogBudget(
    state.terminalHeight,
    state.staticExtraHeight,
    pinnedHeaderHeight,
    exitWarningHeight,
    state.useTerminalBuffer && dialogReplacesTranscript(state),
  );
  if (!state.applicationUpdate?.visible) {
    return { budget, compactUpdate: undefined };
  }
  const updateHeight = getApplicationUpdateDialogMaxHeight(
    state.terminalHeight,
    state.staticExtraHeight,
    pinnedHeaderHeight,
    exitWarningHeight,
  );
  return {
    budget,
    compactUpdate: updateHeight > budget ? updateHeight : undefined,
  };
}
