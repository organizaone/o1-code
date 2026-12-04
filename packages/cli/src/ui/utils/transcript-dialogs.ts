/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { UIState } from '../contexts/UIStateContext.js';

export type TranscriptDialogState = Pick<
  UIState,
  | 'isExtensionsManagerDialogOpen'
  | 'isAgentsManagerDialogOpen'
  | 'isSettingsDialogOpen'
  | 'isModelDialogOpen'
  | 'isThemeDialogOpen'
  | 'isStatsDialogOpen'
  | 'isResumeDialogOpen'
  | 'openingSession'
  | 'isDeleteDialogOpen'
  | 'isRewindSelectorOpen'
  | 'isDiffDialogOpen'
  | 'isRemoteDialogOpen'
  | 'confirmationRequest'
  | 'auth'
  | 'applicationUpdate'
>;

/**
 * Whether an open dialog takes the transcript's place in full-screen mode.
 * MainContent hides the conversation for these, and the layout then gives the
 * dialog every row under the header, so both must read this one list.
 */
export const dialogReplacesTranscript = (
  state: TranscriptDialogState,
): boolean =>
  state.isExtensionsManagerDialogOpen ||
  state.isAgentsManagerDialogOpen ||
  state.isSettingsDialogOpen ||
  state.isModelDialogOpen ||
  state.isThemeDialogOpen ||
  state.isStatsDialogOpen ||
  state.isResumeDialogOpen ||
  // The outgoing transcript would only repaint before being replaced.
  Boolean(state.openingSession) ||
  state.isDeleteDialogOpen ||
  state.isRewindSelectorOpen ||
  state.isDiffDialogOpen ||
  state.isRemoteDialogOpen ||
  // A command's confirmation stands on its own: the rows of transcript
  // left above it, thinking line included, read as part of the dialog.
  Boolean(state.confirmationRequest) ||
  Boolean(state.auth?.isAuthDialogOpen) ||
  Boolean(state.auth?.isAuthenticating) ||
  Boolean(state.auth?.authError) ||
  // DefaultAppLayout leaves MainContent out while the update dialog shows.
  Boolean(state.applicationUpdate?.visible);
