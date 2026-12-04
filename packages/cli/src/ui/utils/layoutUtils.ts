/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @fileoverview Shared layout calculation utilities for the terminal UI.
 */

/**
 * Calculate the widths for the input prompt area based on terminal width.
 *
 * Returns the content width (for the text buffer), the total container width
 * (including border + padding + prefix), the suggestions dropdown width,
 * and the frame overhead constant.
 */
export const calculatePromptWidths = (terminalWidth: number) => {
  // Border (2) + padding (2)
  const FRAME_PADDING_AND_BORDER = 4;
  const PROMPT_PREFIX_WIDTH = 2; // '> ' or '! '
  const MIN_CONTENT_WIDTH = 2;

  // The box spans the full terminal width, so the typed text wraps at its
  // inner edge — not at a fraction of it, which left a dead column band on
  // the right of every wrapped line.
  const innerContentWidth =
    terminalWidth - FRAME_PADDING_AND_BORDER - PROMPT_PREFIX_WIDTH;

  const inputWidth = Math.max(MIN_CONTENT_WIDTH, innerContentWidth);
  const FRAME_OVERHEAD = FRAME_PADDING_AND_BORDER + PROMPT_PREFIX_WIDTH;
  const containerWidth = inputWidth + FRAME_OVERHEAD;
  const suggestionsWidth = Math.max(20, Math.floor(terminalWidth * 1.0));

  return {
    inputWidth,
    containerWidth,
    suggestionsWidth,
    frameOverhead: FRAME_OVERHEAD,
  } as const;
};

export const MAIN_CONTENT_HEIGHT_RESERVATION = 2;

export const getInputViewportHeight = (
  terminalHeight: number,
  pinnedHeaderHeight: number,
  maximumLines: number,
): number => {
  // Keep a three-row transcript, composer gap, activity legend, input borders,
  // overflow indicator, line-count hint and footer outside the editable rows.
  const chromeRows = 3 + 1 + 1 + 2 + 1 + 1 + 1;
  return Math.max(
    1,
    Math.min(maximumLines, terminalHeight - pinnedHeaderHeight - chromeRows),
  );
};

export const clampDialogHeight = (
  height: number | undefined,
): number | undefined =>
  height === undefined ? undefined : Math.max(1, Math.floor(height));

/**
 * Returns the max row budget for dialogs rendered in the input/control area.
 *
 * The row reservation matches AppContainer's main-content height
 * reservation. Keeping the same buffer here prevents a newly opened dialog from
 * painting into the terminal's bottom rows before control-height measurement
 * settles.
 */
export const getDialogMaxHeight = (
  terminalHeight: number,
  staticExtraHeight: number,
  pinnedHeaderHeight = 0,
): number =>
  Math.max(
    1,
    terminalHeight -
      staticExtraHeight -
      MAIN_CONTENT_HEIGHT_RESERVATION -
      pinnedHeaderHeight,
  );

/** Rows the "Press Ctrl+C/D again to exit" warnings take under a dialog. */
export const getExitWarningHeight = (
  ctrlCPressedOnce: boolean,
  ctrlDPressedOnce: boolean,
): number => (ctrlCPressedOnce ? 2 : 0) + (ctrlDPressedOnce ? 2 : 0);

/**
 * Returns the row budget for a full-screen dialog that replaces the
 * conversation: every row under the pinned header except the exit warnings.
 * The inline reservation of {@link getDialogMaxHeight} exists for transcript
 * rows that such a dialog hides, so keeping it would only leave blank rows
 * at the bottom of the screen.
 */
export const getFullScreenDialogMaxHeight = (
  terminalHeight: number,
  pinnedHeaderHeight: number,
  exitWarningHeight: number,
): number =>
  Math.max(1, terminalHeight - pinnedHeaderHeight - exitWarningHeight);

/**
 * Rows of a dialog in the input/control area. A dialog that takes the
 * transcript's place in full-screen mode gets the full-screen budget; any
 * other keeps the inline one. The layout's dialog box and the dialogs inside
 * it both read this, so a list is sized to the box it is drawn in.
 */
export const getDialogBudget = (
  terminalHeight: number,
  staticExtraHeight: number,
  pinnedHeaderHeight: number,
  exitWarningHeight: number,
  replacesTranscript: boolean,
): number =>
  replacesTranscript
    ? getFullScreenDialogMaxHeight(
        terminalHeight,
        pinnedHeaderHeight,
        exitWarningHeight,
      )
    : getDialogMaxHeight(terminalHeight, staticExtraHeight, pinnedHeaderHeight);

export const getApplicationUpdateDialogMaxHeight = (
  terminalHeight: number,
  staticExtraHeight: number,
  pinnedHeaderHeight: number,
  exitWarningHeight: number,
): number => {
  const inlineHeight = getDialogMaxHeight(
    terminalHeight,
    staticExtraHeight,
    pinnedHeaderHeight,
  );
  // A version, two choices and their frame need six rows. Give a compact
  // update the transcript's rows instead of clipping its primary actions.
  return inlineHeight < 6
    ? getFullScreenDialogMaxHeight(
        terminalHeight,
        pinnedHeaderHeight,
        exitWarningHeight,
      )
    : inlineHeight;
};
