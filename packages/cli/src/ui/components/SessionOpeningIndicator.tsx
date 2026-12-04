/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type React from 'react';
import { Box, Text, useIsScreenReaderEnabled } from 'ink';
import { theme, extendedTheme } from '../semantic-colors.js';
import { t } from '../../i18n/index.js';
import { glyphs } from '../glyphs.js';
import { Spinner } from './RespondingSpinner.js';
import { formatTurnTime } from './footer-zones.js';
import { useTimer } from '../hooks/useTimer.js';

interface SessionOpeningIndicatorProps {
  sessionId: string;
  /** The name the picker showed; without it the line says only that a session opens. */
  title?: string;
  width: number;
}

/**
 * Stands where the session picker was while the chosen session loads, so a
 * slow load never looks like a closed picker that did nothing.
 */
export const SessionOpeningIndicator: React.FC<
  SessionOpeningIndicatorProps
> = ({ sessionId, title, width }) => {
  const elapsedSeconds = useTimer(true, sessionId);
  // The spinner's screen-reader text would repeat the label.
  const isScreenReaderEnabled = useIsScreenReaderEnabled();
  const label = title ? t('Opening session') : t('Opening session…');
  return (
    <Box
      borderStyle={glyphs().borderStyle}
      borderColor={extendedTheme.ui.rule}
      paddingX={1}
      width={width}
    >
      {!isScreenReaderEnabled && (
        <Box marginRight={1} flexShrink={0}>
          <Spinner color={extendedTheme.ui.brand} />
        </Box>
      )}
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end">
          <Text color={theme.text.secondary}>{label}</Text>
          {title ? (
            <>
              <Text color={extendedTheme.ui.separator}>{' · '}</Text>
              <Text color={theme.text.primary} bold>
                {title}
              </Text>
            </>
          ) : null}
        </Text>
      </Box>
      <Box marginLeft={1} flexShrink={0}>
        <Text color={extendedTheme.text.muted}>
          {formatTurnTime(elapsedSeconds)}
        </Text>
      </Box>
    </Box>
  );
};
