/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { Config } from '../config/config.js';
import {
  BaseDeclarativeTool,
  BaseToolInvocation,
  Kind,
  type ToolResult,
} from './tools.js';
import { ToolDisplayNames, ToolNames } from './tool-names.js';

export type ProblemKind =
  | 'environment'
  | 'instructions'
  | 'tooling'
  | 'access'
  | 'other';

export interface ReportProblemParams {
  kind: ProblemKind;
  summary: string;
  details?: string;
}

/** A problem the model reported during an unattended run. */
export interface ProblemReport extends ReportProblemParams {
  /** ISO time the report was made. */
  at: string;
}

const PROBLEM_KINDS: readonly ProblemKind[] = [
  'environment',
  'instructions',
  'tooling',
  'access',
  'other',
];

const DESCRIPTION = `Report a problem with this run to the person who reads its results later. Nobody is watching this run, so a problem you only work around in silence is never fixed: a broken or missing dependency, a test that fails before you change anything, instructions that contradict each other or the code, a tool that misbehaves, access you were not given.

Report it when you notice it, then carry on with whatever part of the task you still can. This records the problem and does nothing else: it does not stop the run, ask anyone or wait for an answer. Do not use it for progress notes or for ordinary failures you are about to fix yourself.`;

class ReportProblemInvocation extends BaseToolInvocation<
  ReportProblemParams,
  ToolResult
> {
  constructor(
    private readonly config: Config,
    params: ReportProblemParams,
  ) {
    super(params);
  }

  getDescription(): string {
    return `Report problem: ${this.params.summary}`;
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    const report: ProblemReport = {
      kind: this.params.kind,
      summary: this.params.summary.trim(),
      ...(this.params.details?.trim()
        ? { details: this.params.details.trim() }
        : {}),
      at: new Date().toISOString(),
    };
    this.config.recordProblemReport(report);
    return {
      llmContent:
        'The problem was recorded for whoever reads this run. Carry on with what you can still do, and mention it in your final answer.',
      returnDisplay: `Problem reported (${report.kind}): ${report.summary}`,
    };
  }
}

/**
 * Lets the model flag a problem in a run nobody is watching. Registered only
 * for headless runs; the reports reach the transcript as tool calls and the
 * headless JSON result as `problem_reports`.
 */
export class ReportProblemTool extends BaseDeclarativeTool<
  ReportProblemParams,
  ToolResult
> {
  static readonly Name: string = ToolNames.REPORT_PROBLEM;

  constructor(private readonly config: Config) {
    super(
      ReportProblemTool.Name,
      ToolDisplayNames.REPORT_PROBLEM,
      DESCRIPTION,
      Kind.Think,
      {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'summary'],
        properties: {
          kind: {
            type: 'string',
            enum: [...PROBLEM_KINDS],
            description:
              'environment: the machine or the project setup; instructions: the request, AGENTS.md or a skill; tooling: a tool of yours; access: a permission or credential you lack.',
          },
          summary: {
            type: 'string',
            minLength: 1,
            maxLength: 500,
            description: 'One sentence a person can act on.',
          },
          details: {
            type: 'string',
            maxLength: 4000,
            description:
              'What you saw (commands, error text, file paths) and what you did about it.',
          },
        },
      },
      false, // isOutputMarkdown
      false, // canUpdateOutput
      false, // shouldDefer: a problem is worth reporting before any search
    );
  }

  protected override validateToolParamValues(
    params: ReportProblemParams,
  ): string | null {
    return params.summary.trim() ? null : 'summary must not be blank.';
  }

  protected createInvocation(params: ReportProblemParams) {
    return new ReportProblemInvocation(this.config, params);
  }
}
