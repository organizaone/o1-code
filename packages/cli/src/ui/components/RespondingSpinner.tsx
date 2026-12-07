/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useEffect, useState } from 'react';
import { Text, useIsScreenReaderEnabled } from 'ink';
import InkSpinner from 'ink-spinner';
import type { SpinnerName } from 'cli-spinners';
import { useStreamingContext } from '../contexts/StreamingContext.js';
import { StreamingState } from '../types.js';
import {
  SCREEN_READER_LOADING,
  SCREEN_READER_RESPONDING,
} from '../textConstants.js';
import { theme } from '../semantic-colors.js';
import { glyphs } from '../glyphs.js';

/** The frame rate of cli-spinners' `dots`, which the braille frames copy. */
const DOTS_INTERVAL_MS = 80;

const TMUX_SPINNER_INTERVAL_MS = 750;
const TMUX_SPINNER_FRAMES = ['. ', '..'];

interface RespondingSpinnerProps {
  /**
   * Optional string to display when not in Responding state.
   * If not provided and not Responding, renders null.
   */
  nonRespondingDisplay?: string;
  spinnerType?: SpinnerName;
}

export const RespondingSpinner: React.FC<RespondingSpinnerProps> = ({
  nonRespondingDisplay,
  spinnerType = 'dots',
}) => {
  const streamingState = useStreamingContext();
  const isScreenReaderEnabled = useIsScreenReaderEnabled();
  if (streamingState === StreamingState.Responding) {
    return (
      <Spinner spinnerType={spinnerType} altText={SCREEN_READER_RESPONDING} />
    );
  } else if (nonRespondingDisplay) {
    return isScreenReaderEnabled ? (
      <Text>{SCREEN_READER_LOADING}</Text>
    ) : (
      <Text color={theme.text.primary}>{nonRespondingDisplay}</Text>
    );
  }
  return null;
};

interface SpinnerProps {
  spinnerType?: SpinnerName;
  altText?: string;
  /** Frame colour; the primary text colour when omitted. */
  color?: string;
}

/** Advances a frame index while `active`; schedules nothing otherwise. */
function useFrameIndex(
  frameCount: number,
  intervalMs: number,
  active: boolean,
): number {
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    if (!active || frameCount === 0) {
      return;
    }

    const interval = setInterval(() => {
      setFrameIndex((index) => (index + 1) % frameCount);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [active, frameCount, intervalMs]);

  return frameIndex;
}

/**
 * The spinner frame for a one-cell status marker, or `undefined` when the
 * marker should stay still: not `active`, or a screen reader is on. Always
 * draws the glyph set's frames, never the two-cell tmux frames, so the
 * marker keeps the width of the static glyph it replaces.
 */
export function useMarkerSpinnerFrame(active: boolean): string | undefined {
  const isScreenReaderEnabled = useIsScreenReaderEnabled();
  const frames = glyphs().spinnerFrames;
  const animate = active && !isScreenReaderEnabled;
  const frameIndex = useFrameIndex(
    frames.length,
    process.env['TMUX'] ? TMUX_SPINNER_INTERVAL_MS : DOTS_INTERVAL_MS,
    animate,
  );
  return animate ? frames[frameIndex % frames.length] : undefined;
}

export const Spinner: React.FC<SpinnerProps> = ({
  spinnerType = 'dots',
  altText,
  color = theme.text.primary,
}) => {
  const isScreenReaderEnabled = useIsScreenReaderEnabled();
  const isTmux = Boolean(process.env['TMUX']);
  // The default spinner draws the glyph set's frames: braille normally, and
  // ASCII in compatibility mode, where consoles lack braille (spec §9).
  const frames = isTmux
    ? TMUX_SPINNER_FRAMES
    : spinnerType === 'dots'
      ? glyphs().spinnerFrames
      : undefined;
  const frameInterval = isTmux ? TMUX_SPINNER_INTERVAL_MS : DOTS_INTERVAL_MS;
  const frameIndex = useFrameIndex(
    frames?.length ?? 0,
    frameInterval,
    !isScreenReaderEnabled && Boolean(frames),
  );

  if (isScreenReaderEnabled) {
    return <Text>{altText}</Text>;
  }

  if (frames) {
    // Note: must NOT wrap in <Box> here — Spinner is rendered inside a
    // <Text> in Footer.tsx (`<Text>...<Spinner /> {msg}</Text>`), and
    // Ink forbids <Box> nested inside <Text>.
    return <Text color={color}>{frames[frameIndex % frames.length]}</Text>;
  }

  return (
    <Text color={color}>
      <InkSpinner type={spinnerType} />
    </Text>
  );
};
