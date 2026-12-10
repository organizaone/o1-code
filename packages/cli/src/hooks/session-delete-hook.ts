/**
 * @license
 * Copyright 2025 O1-Code
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config, DebugLogger } from '@organizaone/o1-code-core';
import {
  deleteGatewayArtifactsForSession,
  flushGatewayArtifactDeletionsFor,
} from '@organizaone/o1-code-core/tools/artifact/gateway-deletions.js';

export function fireSessionDeleteHook(
  config: Config,
  sessionId: string,
  logger: DebugLogger = config.getDebugLogger(),
): void {
  deleteSessionGatewayArtifacts(config, sessionId);
  void config
    .getHookSystem()
    ?.fireSessionDeleteEvent(sessionId)
    .catch((error) => {
      logger.warn(
        `SessionDelete hook failed for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
}

/**
 * The gateway copies of a deleted session's artifacts go too, without
 * holding up the deletion; the gateway expires them on its own if this
 * never lands.
 */
function deleteSessionGatewayArtifacts(
  config: Config,
  sessionId: string,
): void {
  try {
    const clientVersion = config.getCliVersion();
    void deleteGatewayArtifactsForSession(
      config.getContentGeneratorConfig(),
      sessionId,
      clientVersion ? { clientVersion } : {},
    );
  } catch {
    // Housekeeping; the gateway expires the artifacts on its own.
  }
}

/**
 * Sends the gateway deletions of sessions removed where no gateway key was
 * at hand (the Web Shell daemon, the sessions panel). Fire and forget.
 */
export function flushQueuedGatewayArtifactDeletions(config: Config): void {
  try {
    const clientVersion = config.getCliVersion?.();
    void flushGatewayArtifactDeletionsFor(
      config.getContentGeneratorConfig?.(),
      clientVersion ? { clientVersion } : {},
    );
  } catch {
    // Housekeeping; the gateway expires the artifacts on its own.
  }
}
