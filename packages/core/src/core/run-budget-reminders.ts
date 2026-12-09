/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * Where a run stands against its limits when a request is about to go out.
 * A limit at or below zero is absent.
 */
export interface RunBudgetSnapshot {
  /** Session turns counted so far, the request being sent included. */
  turnsUsed: number;
  maxTurns: number;
  elapsedMs: number;
  maxDurationMs: number;
  /** Prompt tokens of the last request, 0 when none was measured yet. */
  promptTokens: number;
  /** Where the compaction warning tier starts (see `computeThresholds`). */
  compactionWarnTokens: number;
  /** Where automatic compaction runs. */
  compactionAutoTokens: number;
}

function formatMinutes(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}

/** Fractions of the time budget at which the run is reminded of it. */
const TIME_STAGES = [0.5, 0.75, 0.9] as const;
/** The turn reminder fires once at most this share of the turns is left. */
const TURN_SHARE = 0.25;

/**
 * Tells the model about the limits it is running against, once per
 * threshold: the turns left under `maxSessionTurns`, the time left under the
 * wall-clock budget, and the context about to be compacted. A model that
 * cannot see a limit coming spends its last turn mid-edit; one that does can
 * leave the work in a state someone can pick up.
 */
export class RunBudgetReminders {
  private turnStage: 0 | 1 | 2 = 0;
  private timeStage = 0;
  private contextReminded = false;

  /** A new run started its clock: its time stages start over. */
  restartClock(): void {
    this.timeStage = 0;
  }

  take(snapshot: RunBudgetSnapshot): string[] {
    return [
      this.takeTurnReminder(snapshot),
      this.takeTimeReminder(snapshot),
      this.takeContextReminder(snapshot),
    ].filter((reminder): reminder is string => reminder !== undefined);
  }

  private takeTurnReminder({
    turnsUsed,
    maxTurns,
  }: RunBudgetSnapshot): string | undefined {
    if (maxTurns <= 0) return undefined;
    const left = maxTurns - turnsUsed;
    if (left <= 0 && this.turnStage < 2) {
      this.turnStage = 2;
      return `This is the last turn the session allows (${maxTurns}): a tool call made now will not get another turn to act on its result. Use this turn for your final answer: what is done, what is not, and how to pick it up.`;
    }
    if (
      left > 0 &&
      left <= Math.floor(maxTurns * TURN_SHARE) &&
      !this.turnStage
    ) {
      this.turnStage = 1;
      return `${left} of the ${maxTurns} turns this session allows ${left === 1 ? 'is' : 'are'} left after this one. Plan to finish inside them: bring the work to a state that builds and can be picked up, rather than starting something you cannot complete, and keep the last turn for your report.`;
    }
    return undefined;
  }

  private takeTimeReminder({
    elapsedMs,
    maxDurationMs,
  }: RunBudgetSnapshot): string | undefined {
    if (maxDurationMs <= 0) return undefined;
    let stage = this.timeStage;
    while (
      stage < TIME_STAGES.length &&
      elapsedMs >= TIME_STAGES[stage] * maxDurationMs
    ) {
      stage++;
    }
    if (stage === this.timeStage) return undefined;
    this.timeStage = stage;
    const left = Math.max(0, maxDurationMs - elapsedMs);
    const share = Math.round(TIME_STAGES[stage - 1] * 100);
    return `${share}% of this run's time limit has passed: ${formatMinutes(left)} of ${formatMinutes(maxDurationMs)} remain. The run is stopped when the limit is reached, whatever is in progress, so ${stage === TIME_STAGES.length ? 'wrap up now: leave the work in a consistent state and report what remains' : 'pace the remaining work to finish before it'}.`;
  }

  private takeContextReminder({
    promptTokens,
    compactionWarnTokens,
    compactionAutoTokens,
  }: RunBudgetSnapshot): string | undefined {
    if (compactionAutoTokens <= 0) return undefined;
    // Below the warning tier again means a compaction ran: arm the next one.
    if (promptTokens < compactionWarnTokens) {
      this.contextReminded = false;
      return undefined;
    }
    if (this.contextReminded || promptTokens >= compactionAutoTokens) {
      return undefined;
    }
    this.contextReminded = true;
    return `The conversation is close to the size at which earlier turns are summarized automatically. The summary keeps the gist, not every detail, so make sure what you will still need (decisions, file paths, the remaining steps) is in your todo list or in files. There is no need to rush or cut the work short.`;
  }
}
