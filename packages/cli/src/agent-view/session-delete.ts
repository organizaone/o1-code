/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { queueGatewayArtifactDeletion } from '@organizaone/o1-code-core/tools/artifact/gateway-deletions.js';
import { SessionService } from '@organizaone/o1-code-core/services/sessionService.js';
import { Logger } from '@organizaone/o1-code-core/core/logger.js';
import { Storage } from '@organizaone/o1-code-core/config/storage.js';
import type { AgentSessionRow } from './session-catalog.js';

export type AgentSessionDeleteRefusal = 'current' | 'elsewhere' | 'busy';

/**
 * Why a row cannot be deleted from the sessions panel, or undefined when it
 * can. A session held by a terminal outside the supervisor would keep writing
 * to the transcript this deletes, and one whose state is changing (starting,
 * restarting, hibernating, or a workspace conflict) has no safe owner to close.
 * A managed session attached to another foreground terminal is refused by the
 * supervisor itself (`removeManaged` fails with code `session_attached`),
 * which alone can tell a live attach from a stale flag.
 */
export function agentSessionDeleteRefusal(
  row: AgentSessionRow,
): AgentSessionDeleteRefusal | undefined {
  if (row.current) return 'current';
  if (row.source === 'direct') return 'elsewhere';
  if (row.status === 'unknown') return 'busy';
  return undefined;
}

export interface AgentSessionDeleteDeps {
  /**
   * Closes a managed session and drops it from the supervisor's roster,
   * refusing one another terminal is attached to.
   */
  removeManaged(sessionId: string): Promise<unknown>;
  runtimeBaseDir?: string;
}

/**
 * Deletes a session the way `/delete` does: the transcript goes, and so do its
 * prompts in the project's shared ↑-history. A managed session is closed
 * first, so its worker cannot write the transcript back. The SessionDelete
 * hook is not fired: the panel runs outside any session, with no settings to
 * read the hooks from.
 *
 * @returns false when the transcript was not found.
 */
export async function deleteAgentSession(
  row: AgentSessionRow,
  deps: AgentSessionDeleteDeps,
): Promise<boolean> {
  const refusal = agentSessionDeleteRefusal(row);
  if (refusal) {
    throw new Error(`Session ${row.sessionId} cannot be deleted (${refusal}).`);
  }
  if (row.source === 'live') await deps.removeManaged(row.sessionId);
  const workspace = row.storageWorkspace ?? row.workspace;
  const removed = await new SessionService(workspace, {
    ...(deps.runtimeBaseDir ? { runtimeBaseDir: deps.runtimeBaseDir } : {}),
  }).removeSession(row.sessionId);
  if (removed) {
    // No gateway key here: the next session that has one sends the deletion.
    void queueGatewayArtifactDeletion(row.sessionId).catch(() => undefined);
    try {
      const logger = new Logger(
        row.sessionId,
        new Storage(workspace, deps.runtimeBaseDir),
      );
      await logger.initialize();
      await logger.removeSessionsMessages([row.sessionId]);
    } catch {
      // The transcript is gone; a stale ↑-history row is not worth failing on.
    }
  }
  // A managed session that never saved a transcript is gone once closed.
  return removed || (row.source === 'live' && !row.transcriptPath);
}
