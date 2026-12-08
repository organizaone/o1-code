/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import type { Config } from '../config/config.js';
import { ReportProblemTool, type ProblemReport } from './report-problem.js';

function fakeConfig() {
  const reports: ProblemReport[] = [];
  const config = {
    recordProblemReport: (report: ProblemReport) => reports.push(report),
    getProblemReports: () => reports,
  } as unknown as Config;
  return { config, reports };
}

describe('ReportProblemTool', () => {
  it('records the report and tells the model to carry on', async () => {
    const { config, reports } = fakeConfig();
    const tool = new ReportProblemTool(config);

    const result = await tool
      .build({
        kind: 'environment',
        summary: '  The test suite fails before any change.  ',
        details: 'npm test: 3 failures in src/date.test.js',
      })
      .execute(new AbortController().signal);

    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      kind: 'environment',
      summary: 'The test suite fails before any change.',
      details: 'npm test: 3 failures in src/date.test.js',
    });
    expect(Date.parse(reports[0].at)).not.toBeNaN();
    expect(result.llmContent).toContain('Carry on');
    expect(result.error).toBeUndefined();
  });

  it('leaves out blank details', async () => {
    const { config, reports } = fakeConfig();
    await new ReportProblemTool(config)
      .build({ kind: 'other', summary: 'x', details: '   ' })
      .execute(new AbortController().signal);
    expect(reports[0]).not.toHaveProperty('details');
  });

  it('refuses a blank summary or an unknown kind', () => {
    const tool = new ReportProblemTool(fakeConfig().config);
    expect(tool.validateToolParams({ kind: 'other', summary: '   ' })).toMatch(
      /blank/,
    );
    expect(
      tool.validateToolParams({
        kind: 'weather' as ProblemReport['kind'],
        summary: 'x',
      }),
    ).not.toBeNull();
  });
});
