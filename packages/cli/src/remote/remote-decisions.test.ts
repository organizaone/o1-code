/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it, vi } from 'vitest';
import {
  ToolConfirmationOutcome,
  type ToolCallConfirmationDetails,
} from '@organizaone/o1-code-core/tools/tools.js';
import {
  REMOTE_ANSWERS,
  REMOTE_OTHER_ANSWER,
  RemoteDecisionBridge,
  describeToolConfirmation,
  remoteAnswerApplies,
  remoteAnswerToConfirmation,
} from './remote-decisions.js';

const onConfirm = vi.fn().mockResolvedValue(undefined);

const exec: ToolCallConfirmationDetails = {
  type: 'exec',
  title: 'Shell',
  command: 'npm test',
  rootCommand: 'npm',
  onConfirm,
};

const ask: ToolCallConfirmationDetails = {
  type: 'ask_user_question',
  title: 'Question',
  questions: [
    {
      question: 'Which library?',
      header: 'Library',
      options: [
        { label: 'date-fns', description: 'Small' },
        { label: 'dayjs', description: 'Tiny' },
      ],
    },
  ],
  onConfirm,
};

const two: ToolCallConfirmationDetails = {
  ...ask,
  type: 'ask_user_question',
  questions: [
    ask.questions[0]!,
    {
      question: 'Which features?',
      header: 'Features',
      multiSelect: true,
      options: [
        { label: 'Parsing', description: '' },
        { label: 'Formatting', description: '' },
      ],
    },
  ],
};

describe('describeToolConfirmation', () => {
  it('offers a shell command as once / always / deny, without the editor', () => {
    const spec = describeToolConfirmation(exec, { trustedFolder: true });
    expect(spec).toMatchObject({
      kind: 'can_use_tool',
      summary: 'npm test',
    });
    expect(spec?.options.map((o) => o.value)).toEqual([
      ToolConfirmationOutcome.ProceedOnce,
      ToolConfirmationOutcome.ProceedAlwaysProject,
      ToolConfirmationOutcome.Cancel,
    ]);
    expect(spec?.options.at(-1)?.danger).toBe(true);
    expect(spec?.options.map((o) => o.value)).not.toContain(
      ToolConfirmationOutcome.ModifyWithEditor,
    );
  });

  it('withholds the always option in an untrusted folder', () => {
    const spec = describeToolConfirmation(exec, { trustedFolder: false });
    expect(spec?.options.map((o) => o.value)).toEqual([
      ToolConfirmationOutcome.ProceedOnce,
      ToolConfirmationOutcome.Cancel,
    ]);
  });

  it('puts a single question with its options, an "other" and the question itself', () => {
    const spec = describeToolConfirmation(ask, { trustedFolder: true });
    expect(spec).toMatchObject({ kind: 'ask_user', title: 'Which library?' });
    expect(spec?.options.map((o) => o.value)).toEqual([
      'date-fns',
      'dayjs',
      REMOTE_OTHER_ANSWER,
      REMOTE_ANSWERS,
    ]);
    expect(spec?.questions).toEqual([
      {
        question: 'Which library?',
        header: 'Library',
        options: [
          { label: 'date-fns', description: 'Small' },
          { label: 'dayjs', description: 'Tiny' },
        ],
      },
    ]);
  });

  it('sends a multi-question ask whole, to be answered at once', () => {
    const spec = describeToolConfirmation(two, { trustedFolder: true });
    expect(spec).toMatchObject({ kind: 'ask_user', summary: '' });
    expect(spec?.options.map((o) => o.value)).toEqual([
      REMOTE_ANSWERS,
      ToolConfirmationOutcome.Cancel,
    ]);
    expect(spec?.options.at(-1)?.danger).toBe(true);
    expect(spec?.questions).toEqual([
      {
        question: 'Which library?',
        header: 'Library',
        options: [
          { label: 'date-fns', description: 'Small' },
          { label: 'dayjs', description: 'Tiny' },
        ],
      },
      {
        question: 'Which features?',
        header: 'Features',
        multi_select: true,
        options: [{ label: 'Parsing' }, { label: 'Formatting' }],
      },
    ]);
  });

  it('sends a single multi-select question whole, without per-option picks', () => {
    const multi: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [two.questions[1]!],
    };
    const spec = describeToolConfirmation(multi, { trustedFolder: true });
    expect(spec?.options.map((o) => o.value)).toEqual([
      REMOTE_ANSWERS,
      ToolConfirmationOutcome.Cancel,
    ]);
    expect(spec?.questions?.[0]).toMatchObject({ multi_select: true });
  });

  it('describes a plan with its exits', () => {
    const plan: ToolCallConfirmationDetails = {
      type: 'plan',
      title: 'Ship it?',
      plan: '1. do\n2. done',
      prePlanMode: 'auto-edit',
      onConfirm,
    };
    const spec = describeToolConfirmation(plan, { trustedFolder: true });
    expect(spec).toMatchObject({ kind: 'plan', summary: '1. do\n2. done' });
    expect(spec?.options.map((o) => o.value)).toEqual([
      ToolConfirmationOutcome.RestorePrevious,
      ToolConfirmationOutcome.ProceedAlways,
      ToolConfirmationOutcome.ProceedOnce,
      ToolConfirmationOutcome.Cancel,
    ]);
  });
});

describe('remoteAnswerToConfirmation', () => {
  it('applies an offered outcome and refuses one that was not offered', () => {
    const spec = describeToolConfirmation(exec, { trustedFolder: false })!;
    expect(
      remoteAnswerToConfirmation(exec, spec, { outcome: 'proceed_once' }),
    ).toEqual({ outcome: ToolConfirmationOutcome.ProceedOnce });
    expect(
      remoteAnswerToConfirmation(exec, spec, {
        outcome: 'proceed_always_project',
      }),
    ).toBeNull();
  });

  it('turns a question’s answer, picked or typed, into the tool’s answers', () => {
    const spec = describeToolConfirmation(ask, { trustedFolder: true })!;
    expect(remoteAnswerToConfirmation(ask, spec, { outcome: 'dayjs' })).toEqual(
      {
        outcome: ToolConfirmationOutcome.ProceedOnce,
        payload: { answers: { 0: 'dayjs' } },
      },
    );
    expect(
      remoteAnswerToConfirmation(ask, spec, {
        outcome: REMOTE_OTHER_ANSWER,
        payload: { text: '  luxon ' },
      }),
    ).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: 'luxon' } },
    });
    expect(
      remoteAnswerToConfirmation(ask, spec, { outcome: REMOTE_OTHER_ANSWER }),
    ).toBeNull();
    expect(
      remoteAnswerToConfirmation(ask, spec, {
        outcome: REMOTE_ANSWERS,
        payload: { answers: { 0: 'date-fns' } },
      }),
    ).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: 'date-fns' } },
    });
  });

  it('turns every answer of a multi-question ask into the tool’s answers', () => {
    const spec = describeToolConfirmation(two, { trustedFolder: true })!;
    expect(
      remoteAnswerToConfirmation(two, spec, {
        outcome: REMOTE_ANSWERS,
        payload: { answers: { '0': 'luxon', '1': 'Parsing, Formatting ' } },
      }),
    ).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: 'luxon', 1: 'Parsing, Formatting' } },
    });
    expect(
      remoteAnswerToConfirmation(two, spec, {
        outcome: ToolConfirmationOutcome.Cancel,
      }),
    ).toEqual({ outcome: ToolConfirmationOutcome.Cancel });
  });

  it.each([
    ['no payload', undefined],
    ['no answers', {}],
    ['answers as a list', { answers: ['luxon', 'Parsing'] }],
    ['a missing question', { answers: { 0: 'luxon' } }],
    ['an unknown index', { answers: { 0: 'luxon', 1: 'Parsing', 2: 'x' } }],
    ['an index not in canonical form', { answers: { '00': 'luxon', 1: 'x' } }],
    ['a blank answer', { answers: { 0: 'luxon', 1: '  ' } }],
    ['an answer that is not text', { answers: { 0: 'luxon', 1: 1 } }],
  ])('ignores answers with %s', (_label, payload) => {
    const spec = describeToolConfirmation(two, { trustedFolder: true })!;
    expect(
      remoteAnswerToConfirmation(two, spec, {
        outcome: REMOTE_ANSWERS,
        payload,
      }),
    ).toBeNull();
  });

  it('refuses a single pick on a multi-question ask', () => {
    const spec = describeToolConfirmation(two, { trustedFolder: true })!;
    expect(
      remoteAnswerToConfirmation(two, spec, { outcome: 'dayjs' }),
    ).toBeNull();
    expect(
      remoteAnswerToConfirmation(two, spec, {
        outcome: REMOTE_OTHER_ANSWER,
        payload: { text: 'luxon' },
      }),
    ).toBeNull();
  });

  it('keeps an option labelled like a reserved outcome answerable', () => {
    const reserved: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [
        {
          ...ask.questions[0]!,
          options: [
            { label: 'answers', description: '' },
            { label: 'cancel', description: '' },
          ],
        },
      ],
    };
    const spec = describeToolConfirmation(reserved, { trustedFolder: true })!;
    expect(
      remoteAnswerToConfirmation(reserved, spec, { outcome: 'answers' }),
    ).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: 'answers' } },
    });
    expect(
      remoteAnswerToConfirmation(reserved, spec, { outcome: 'cancel' }),
    ).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: 'cancel' } },
    });
  });
});

describe('remoteAnswerApplies', () => {
  it('refuses the answers button sent without answers by an older page', () => {
    const single = describeToolConfirmation(ask, { trustedFolder: true })!;
    expect(remoteAnswerApplies(single, { outcome: REMOTE_ANSWERS })).toBe(
      false,
    );
    expect(remoteAnswerApplies(single, { outcome: 'dayjs' })).toBe(true);
    expect(
      remoteAnswerApplies(single, {
        outcome: REMOTE_OTHER_ANSWER,
        payload: { text: 'luxon' },
      }),
    ).toBe(true);
    const many = describeToolConfirmation(two, { trustedFolder: true })!;
    expect(remoteAnswerApplies(many, { outcome: REMOTE_ANSWERS })).toBe(false);
    expect(
      remoteAnswerApplies(many, { outcome: ToolConfirmationOutcome.Cancel }),
    ).toBe(true);
  });

  it('takes a single question by its labels, uncut, while they fit an option value', () => {
    const label = 'x'.repeat(128);
    const fits: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [
        { ...ask.questions[0]!, options: [{ label, description: '' }] },
      ],
    };
    const spec = describeToolConfirmation(fits, { trustedFolder: true })!;
    expect(remoteAnswerApplies(spec, { outcome: label })).toBe(true);
    expect(remoteAnswerToConfirmation(fits, spec, { outcome: label })).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: { answers: { 0: label } },
    });
  });

  it('sends a single question with a label too long for an option value whole', () => {
    const long: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [
        {
          ...ask.questions[0]!,
          options: [{ label: 'x'.repeat(300), description: '' }],
        },
      ],
    };
    const spec = describeToolConfirmation(long, { trustedFolder: true })!;
    expect(spec.options.map((o) => o.value)).toEqual([
      REMOTE_ANSWERS,
      ToolConfirmationOutcome.Cancel,
    ]);
    expect(spec.questions?.[0]?.options[0]?.label.length).toBe(200);
    const answer = {
      outcome: REMOTE_ANSWERS,
      payload: { answers: { 0: 'x'.repeat(199) + '…' } },
    };
    expect(remoteAnswerApplies(spec, answer)).toBe(true);
    expect(remoteAnswerToConfirmation(long, spec, answer)).toEqual({
      outcome: ToolConfirmationOutcome.ProceedOnce,
      payload: answer.payload,
    });
    const cancel = { outcome: ToolConfirmationOutcome.Cancel };
    expect(remoteAnswerApplies(spec, cancel)).toBe(true);
    expect(remoteAnswerToConfirmation(long, spec, cancel)).toEqual(cancel);
  });

  it('keeps questions too large for a request in the terminal', () => {
    const big = (q: (typeof ask.questions)[number]) => ({
      ...q,
      question: '\u0001'.repeat(2000),
      options: q.options.map((o) => ({
        ...o,
        description: '\u0001'.repeat(600),
      })),
    });
    const many: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [1, 2, 3, 4].map(() => big(two.questions[1]!)),
    };
    expect(describeToolConfirmation(many, { trustedFolder: true })).toBeNull();
    const single: ToolCallConfirmationDetails = {
      ...ask,
      type: 'ask_user_question',
      questions: [
        {
          ...big(ask.questions[0]!),
          options: Array.from({ length: 16 }, (_, i) => ({
            label: `o${i}`,
            description: '\u0001'.repeat(600),
          })),
        },
      ],
    };
    const spec = describeToolConfirmation(single, { trustedFolder: true });
    expect(spec?.questions).toBeUndefined();
    expect(spec?.options.map((o) => o.value)).not.toContain(REMOTE_ANSWERS);
  });
});

describe('RemoteDecisionBridge', () => {
  function agent() {
    const pending = new Map<
      string,
      { resolve: (v: unknown) => void; reject: (e: unknown) => void }
    >();
    return {
      pending,
      requestDecision: vi.fn(
        (req: { id: string }) =>
          new Promise((resolve, reject) => {
            pending.set(req.id, { resolve, reject });
          }),
      ),
      closeDecision: vi.fn(),
    };
  }

  it('applies a viewer’s answer first and closes the request as remote', async () => {
    const a = agent();
    const onAnswer = vi.fn();
    const bridge = new RemoteDecisionBridge(a as never, {
      onAnswer,
      now: () => 1_000,
    });
    const spec = describeToolConfirmation(exec, { trustedFolder: false })!;
    bridge.offer('d1', spec);
    bridge.offer('d1', spec);
    expect(a.requestDecision).toHaveBeenCalledTimes(1);
    bridge.offer('q1', describeToolConfirmation(two, { trustedFolder: true })!);
    expect(a.requestDecision.mock.calls[1]![0]).toMatchObject({
      id: 'q1',
      kind: 'ask_user',
      questions: [{ header: 'Library' }, { multi_select: true }],
    });
    expect(a.requestDecision.mock.calls[0]![0]).toMatchObject({
      id: 'd1',
      kind: 'can_use_tool',
      expiresAt: new Date(1_000 + 3_600_000).toISOString(),
    });

    a.pending.get('d1')!.resolve({ outcome: 'proceed_once', by: 'remote' });
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalled());
    expect(onAnswer).toHaveBeenCalledWith('d1', {
      outcome: 'proceed_once',
      by: 'remote',
    });
    expect(a.closeDecision).toHaveBeenCalledWith(
      'd1',
      'remote',
      'proceed_once',
    );
    expect(bridge.isOpen('d1')).toBe(false);
  });

  it('closes a request the terminal answered first, and ignores a late viewer', async () => {
    const a = agent();
    const onAnswer = vi.fn();
    const bridge = new RemoteDecisionBridge(a as never, { onAnswer });
    bridge.offer(
      'd2',
      describeToolConfirmation(exec, { trustedFolder: false })!,
    );
    bridge.closeLocal('d2', 'cancel');
    expect(a.closeDecision).toHaveBeenCalledWith('d2', 'local', 'cancel');
    a.pending.get('d2')!.reject(new Error('decision_closed'));
    await new Promise((r) => setTimeout(r, 0));
    expect(onAnswer).not.toHaveBeenCalled();
    bridge.closeLocal('d2');
    expect(a.closeDecision).toHaveBeenCalledTimes(1);
  });

  it('puts a question again when a viewer’s answer cannot be applied', async () => {
    const a = agent();
    const onAnswer = vi.fn();
    const bridge = new RemoteDecisionBridge(a as never, { onAnswer });
    bridge.offer('q', describeToolConfirmation(two, { trustedFolder: true })!);
    // A page from before 14.26.0: the answers button, without the answers.
    a.pending.get('q')!.resolve({ outcome: REMOTE_ANSWERS, by: 'remote' });
    await vi.waitFor(() => expect(a.requestDecision).toHaveBeenCalledTimes(2));
    expect(a.closeDecision).toHaveBeenCalledWith('q', 'expired');
    expect(a.requestDecision.mock.calls[1]![0]).toMatchObject({
      id: 'q#2',
      kind: 'ask_user',
    });
    expect(onAnswer).not.toHaveBeenCalled();
    expect(bridge.isOpen('q')).toBe(true);

    const valid = {
      outcome: REMOTE_ANSWERS,
      payload: { answers: { 0: 'dayjs', 1: 'Parsing' } },
      by: 'remote',
    };
    a.pending.get('q#2')!.resolve(valid);
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalledWith('q', valid));
    expect(a.closeDecision).toHaveBeenCalledWith('q#2', 'remote', 'answers');
    expect(bridge.isOpen('q')).toBe(false);
  });

  it('stops asking again after a few answers it cannot apply', async () => {
    const a = agent();
    const bridge = new RemoteDecisionBridge(a as never, { onAnswer: vi.fn() });
    bridge.offer('q', describeToolConfirmation(two, { trustedFolder: true })!);
    for (const id of ['q', 'q#2', 'q#3']) {
      await vi.waitFor(() => expect(a.pending.has(id)).toBe(true));
      a.pending.get(id)!.resolve({ outcome: REMOTE_ANSWERS, by: 'remote' });
    }
    await vi.waitFor(() =>
      expect(a.closeDecision).toHaveBeenCalledWith('q#3', 'expired'),
    );
    expect(a.requestDecision).toHaveBeenCalledTimes(3);
    expect(bridge.isOpen('q')).toBe(false);
  });

  it('closes a question put again under the id it was put with', async () => {
    const a = agent();
    const bridge = new RemoteDecisionBridge(a as never, { onAnswer: vi.fn() });
    bridge.offer('q', describeToolConfirmation(two, { trustedFolder: true })!);
    a.pending.get('q')!.resolve({ outcome: REMOTE_ANSWERS, by: 'remote' });
    await vi.waitFor(() => expect(a.pending.has('q#2')).toBe(true));
    bridge.closeLocal('q', 'cancel');
    expect(a.closeDecision).toHaveBeenLastCalledWith('q#2', 'local', 'cancel');
  });

  it('expires and closes everything on leave', () => {
    const a = agent();
    const bridge = new RemoteDecisionBridge(a as never, { onAnswer: vi.fn() });
    const spec = describeToolConfirmation(exec, { trustedFolder: false })!;
    bridge.offer('d3', spec);
    bridge.offer('d4', spec);
    bridge.expire('d3');
    expect(a.closeDecision).toHaveBeenCalledWith('d3', 'expired');
    bridge.closeAll();
    expect(a.closeDecision).toHaveBeenCalledWith('d4', 'local', null);
    expect(bridge.isOpen('d4')).toBe(false);
  });
});
