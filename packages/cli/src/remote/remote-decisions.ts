/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
  ToolConfirmationOutcome,
  type ToolCallConfirmationDetails,
  type ToolConfirmationPayload,
} from '@organizaone/o1-code-core/tools/tools.js';
import type {
  RemoteAgent,
  RemoteDecision,
  RemoteDecisionKind,
  RemoteDecisionOption,
  RemoteQuestion,
} from '@organizaone/o1-code-core/providers/o1-connect/remote.js';
import { parseAnswerQuestionIndex } from '@organizaone/o1-code-core/permissions/trusted-user-answers.js';
import { t } from '../i18n/index.js';

/** The option a viewer picks to answer a question in its own words (`payload.text`). */
export const REMOTE_OTHER_ANSWER = 'other';

/**
 * The option a viewer picks to answer every question of an ask at once
 * (`payload.answers`: a question's index → its answer).
 */
export const REMOTE_ANSWERS = 'answers';

/** The gateway holds a request open at most an hour, whatever this says. */
export const REMOTE_DECISION_TTL_MS = 60 * 60 * 1000;

/** How many times a question is put to the viewers while their answers cannot be applied. */
const REMOTE_DECISION_MAX_ASKS = 3;

const SUMMARY_CHARS = 4000;

export interface RemoteDecisionSpec {
  kind: RemoteDecisionKind;
  title: string;
  summary: string;
  options: RemoteDecisionOption[];
  /** `ask_user` only: every question of the ask. */
  questions?: RemoteQuestion[];
}

const clip = (text: string): string =>
  text.length > SUMMARY_CHARS ? `${text.slice(0, SUMMARY_CHARS - 1)}…` : text;

const once = (): RemoteDecisionOption => ({
  value: ToolConfirmationOutcome.ProceedOnce,
  label: t('Yes, allow once'),
});
const deny = (label = t('No')): RemoteDecisionOption => ({
  value: ToolConfirmationOutcome.Cancel,
  label,
  danger: true,
});

/**
 * The question the terminal is asking, as a viewer may answer it
 * (contract §5.5): the outcomes the terminal's own prompt offers, minus the
 * ones that need the terminal (an external editor, a toggle of the view).
 * An ask also carries every question, answered at once with `answers`; one
 * with several questions, or several picks, travels only that way.
 */
export function describeToolConfirmation(
  details: ToolCallConfirmationDetails,
  options: { trustedFolder: boolean },
): RemoteDecisionSpec | null {
  const always =
    options.trustedFolder &&
    !('hideAlwaysAllow' in details && details.hideAlwaysAllow);
  switch (details.type) {
    case 'exec':
      return {
        kind: 'can_use_tool',
        title: t("Allow execution of: '{{command}}'?", {
          command: details.rootCommand,
        }),
        summary: clip(details.command),
        options: [
          once(),
          ...(always
            ? [
                {
                  value: ToolConfirmationOutcome.ProceedAlwaysProject,
                  label: t('Always allow in this project'),
                },
              ]
            : []),
          deny(t('No, suggest changes (esc)')),
        ],
      };
    case 'edit':
      return {
        kind: 'can_use_tool',
        title: t('Apply this change?'),
        summary: clip(`${details.filePath}\n${details.fileDiff}`),
        options: [
          once(),
          ...(always
            ? [
                {
                  value: ToolConfirmationOutcome.ProceedAlways,
                  label: t('Yes, allow always'),
                },
              ]
            : []),
          deny(t('No, suggest changes (esc)')),
        ],
      };
    case 'mcp':
      return {
        kind: 'can_use_tool',
        title: t(
          'Allow execution of MCP tool "{{tool}}" from server "{{server}}"?',
          { tool: details.toolDisplayName, server: details.serverName },
        ),
        summary: clip(details.title),
        options: [
          once(),
          ...(always
            ? [
                {
                  value: ToolConfirmationOutcome.ProceedAlwaysProject,
                  label: t('Always allow in this project'),
                },
              ]
            : []),
          deny(t('No, suggest changes (esc)')),
        ],
      };
    case 'info':
      return {
        kind: 'can_use_tool',
        title: clip(details.title),
        summary: clip(
          [details.prompt, ...(details.urls ?? [])].filter(Boolean).join('\n'),
        ),
        options: [
          once(),
          ...(always
            ? [
                {
                  value: ToolConfirmationOutcome.ProceedAlwaysProject,
                  label: t('Always allow in this project'),
                },
              ]
            : []),
          deny(t('No, suggest changes (esc)')),
        ],
      };
    case 'plan':
      return {
        kind: 'plan',
        title: clip(details.title),
        summary: clip(details.plan),
        options: [
          {
            value: ToolConfirmationOutcome.RestorePrevious,
            label: t('Yes, restore previous mode ({{mode}})', {
              mode: details.prePlanMode ?? 'default',
            }),
          },
          ...(options.trustedFolder
            ? [
                {
                  value: ToolConfirmationOutcome.ProceedAlways,
                  label: t('Yes, and auto-accept edits'),
                },
              ]
            : []),
          {
            value: ToolConfirmationOutcome.ProceedOnce,
            label: t('Yes, and manually approve edits'),
          },
          deny(t('No, keep planning (esc)')),
        ],
      };
    case 'ask_user_question': {
      const [question, ...rest] = details.questions;
      if (!question) return null;
      const questions = remoteQuestions(details.questions);
      if (
        rest.length > 0 ||
        question.multiSelect ||
        // An option's label is its value in the request, which the
        // gateway takes up to 128 characters.
        question.options.some((option) => option.label.length > 128)
      ) {
        if (!questions) return null;
        return {
          kind: 'ask_user',
          title: t('Please answer the following question(s):'),
          summary: '',
          questions,
          options: [
            { value: REMOTE_ANSWERS, label: t('Submit answers') },
            deny(t('Cancel')),
          ],
        };
      }
      return {
        kind: 'ask_user',
        title: clip(question.question),
        summary: clip(
          question.options
            .map((option) =>
              option.description
                ? `${option.label}: ${option.description}`
                : option.label,
            )
            .join('\n'),
        ),
        options: [
          ...question.options.map((option) => ({
            value: option.label,
            label: option.label,
          })),
          { value: REMOTE_OTHER_ANSWER, label: t('Other') },
          ...(questions
            ? [{ value: REMOTE_ANSWERS, label: t('Submit answers') }]
            : []),
        ],
        ...(questions ? { questions } : {}),
      };
    }
    default:
      return null;
  }
}

/** The gateway refuses a request whose questions take more than 64 KiB. */
const QUESTIONS_MAX_BYTES = 60 * 1024;

const bound = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/**
 * The questions as a viewer gets them, each text cut where the chat page
 * cuts it; undefined when they would still not fit in a request.
 */
function remoteQuestions(
  questions: ReadonlyArray<{
    question: string;
    header?: string;
    multiSelect?: boolean;
    options: ReadonlyArray<{ label: string; description?: string }>;
  }>,
): RemoteQuestion[] | undefined {
  const remote: RemoteQuestion[] = questions.map((q) => ({
    question: bound(q.question, 2000),
    ...(q.header ? { header: bound(q.header, 60) } : {}),
    ...(q.multiSelect ? { multi_select: true } : {}),
    options: q.options.map((option) => ({
      label: bound(option.label, 200),
      ...(option.description
        ? { description: bound(option.description, 600) }
        : {}),
    })),
  }));
  return Buffer.byteLength(JSON.stringify(remote)) > QUESTIONS_MAX_BYTES
    ? undefined
    : remote;
}

/**
 * A viewer's `payload.answers` as the tool takes them: an answer, not
 * blank, for every question and for nothing else; undefined otherwise.
 */
function remoteAnswers(
  payload: unknown,
  questionCount: number,
): Record<string, string> | undefined {
  const raw = (payload as { answers?: unknown } | null | undefined)?.answers;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const answers: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const index = parseAnswerQuestionIndex(key, questionCount);
    if (index === undefined || typeof value !== 'string') return undefined;
    const text = value.trim();
    if (!text) return undefined;
    answers[index] = text;
  }
  return Object.keys(answers).length === questionCount ? answers : undefined;
}

/**
 * What the terminal applies for a viewer's answer: the outcome the
 * terminal's own prompt would have produced, with the payload the tool
 * expects. Null when the answer names nothing the request offered.
 */
export function remoteAnswerToConfirmation(
  details: ToolCallConfirmationDetails,
  spec: RemoteDecisionSpec,
  answer: Pick<RemoteDecision, 'outcome' | 'payload'>,
): {
  outcome: ToolConfirmationOutcome;
  payload?: ToolConfirmationPayload;
} | null {
  if (details.type === 'ask_user_question') {
    return askAnswer(details.questions, spec, answer);
  }
  if (!spec.options.some((option) => option.value === answer.outcome)) {
    return null;
  }
  return { outcome: answer.outcome as ToolConfirmationOutcome };
}

/**
 * Whether a viewer's answer is one the terminal can apply, judged by the
 * request alone. A page that predates `questions` (a gateway before
 * 14.26.0) shows `answers` as a plain button and sends it without
 * `payload.answers`: that answer is refused here, and the question is put
 * to the viewers again.
 */
export function remoteAnswerApplies(
  spec: RemoteDecisionSpec,
  answer: Pick<RemoteDecision, 'outcome' | 'payload'>,
): boolean {
  if (spec.kind === 'ask_user') {
    const many =
      spec.questions?.length !== 1 || spec.questions[0]?.multi_select;
    // A single question is offered by its own labels, uncut, each its own
    // option value; the reserved options carry a label of their own.
    const questions =
      spec.questions && many
        ? spec.questions.map((q) => ({
            multiSelect: q.multi_select === true,
            options: q.options,
          }))
        : [
            {
              options: spec.options
                .filter((option) => option.value === option.label)
                .map((option) => ({ label: option.value })),
            },
          ];
    return askAnswer(questions, spec, answer) !== null;
  }
  return spec.options.some((option) => option.value === answer.outcome);
}

function askAnswer(
  questions: ReadonlyArray<{
    multiSelect?: boolean;
    options: ReadonlyArray<{ label: string }>;
  }>,
  spec: RemoteDecisionSpec,
  answer: Pick<RemoteDecision, 'outcome' | 'payload'>,
): {
  outcome: ToolConfirmationOutcome;
  payload?: ToolConfirmationPayload;
} | null {
  if (!spec.options.some((option) => option.value === answer.outcome)) {
    return null;
  }
  if (answer.outcome === REMOTE_ANSWERS) {
    const answers = remoteAnswers(answer.payload, questions.length);
    if (answers) {
      return {
        outcome: ToolConfirmationOutcome.ProceedOnce,
        payload: { answers },
      };
    }
  }
  // The reserved options carry a label of their own; an option of the
  // question is offered under its label.
  if (
    answer.outcome === ToolConfirmationOutcome.Cancel &&
    spec.options.some(
      (option) =>
        option.value === ToolConfirmationOutcome.Cancel &&
        option.label !== option.value,
    )
  ) {
    return { outcome: ToolConfirmationOutcome.Cancel };
  }
  const [question, ...rest] = questions;
  if (!question || rest.length > 0 || question.multiSelect) {
    return null;
  }
  // A single question: one of its options, picked by label, or the
  // viewer's own words. An option labelled like a reserved outcome is
  // still that option when no valid `payload.answers` came with it.
  const text =
    answer.outcome === REMOTE_OTHER_ANSWER
      ? typeof (answer.payload as { text?: unknown } | undefined)?.text ===
        'string'
        ? (answer.payload as { text: string }).text.trim() || null
        : null
      : question.options.some((option) => option.label === answer.outcome)
        ? answer.outcome
        : null;
  if (!text) return null;
  return {
    outcome: ToolConfirmationOutcome.ProceedOnce,
    payload: { answers: { 0: text } },
  };
}

export interface RemoteDecisionBridgeOptions {
  /** A viewer answered first: apply it as if typed in the terminal. */
  onAnswer(id: string, answer: RemoteDecision): void;
  now?: () => number;
}

/**
 * Puts the terminal's open questions to the viewers and keeps the
 * first-answer rule (contract §5.5): the terminal's answer closes the
 * request `local`, a viewer's resolves it and is closed `remote` once the
 * terminal applied it, and one the terminal lets go is closed `expired`.
 * A viewer's answer the terminal cannot apply is closed `expired` and the
 * question is put again under a new request id, a few times at most.
 */
export class RemoteDecisionBridge {
  /** By the terminal's own id: the request on the wire and its spec. */
  private readonly open = new Map<
    string,
    { spec: RemoteDecisionSpec; wireId: string; asked: number }
  >();

  constructor(
    private readonly agent: Pick<
      RemoteAgent,
      'requestDecision' | 'closeDecision'
    >,
    private readonly options: RemoteDecisionBridgeOptions,
  ) {}

  isOpen(id: string): boolean {
    return this.open.has(id);
  }

  offer(id: string, spec: RemoteDecisionSpec): void {
    if (this.open.has(id)) return;
    this.ask(id, { spec, wireId: id, asked: 1 });
  }

  private ask(
    id: string,
    entry: { spec: RemoteDecisionSpec; wireId: string; asked: number },
  ): void {
    this.open.set(id, entry);
    const { spec, wireId } = entry;
    const expiresAt = new Date(
      (this.options.now ?? Date.now)() + REMOTE_DECISION_TTL_MS,
    ).toISOString();
    this.agent
      .requestDecision({ id: wireId, expiresAt, ...spec })
      .then((answer) => {
        if (this.open.get(id) !== entry) return;
        this.open.delete(id);
        if (!remoteAnswerApplies(spec, answer)) {
          this.agent.closeDecision(wireId, 'expired');
          if (entry.asked < REMOTE_DECISION_MAX_ASKS) {
            this.ask(id, {
              spec,
              // A new id, so the viewers see a new question; the gateway
              // takes ids up to 128 characters.
              wireId: `${id.slice(0, 100)}#${entry.asked + 1}`,
              asked: entry.asked + 1,
            });
          }
          return;
        }
        this.options.onAnswer(id, answer);
        this.agent.closeDecision(wireId, 'remote', answer.outcome);
      })
      .catch(() => {
        // `decision_closed`: the terminal answered first, or the session
        // ended; nothing is left to apply.
        if (this.open.get(id) === entry) this.open.delete(id);
      });
  }

  /** The terminal answered: tell the viewers, whatever they were about to say. */
  closeLocal(id: string, outcome?: string | null): void {
    const entry = this.open.get(id);
    if (!entry) return;
    this.open.delete(id);
    this.agent.closeDecision(entry.wireId, 'local', outcome ?? null);
  }

  expire(id: string): void {
    const entry = this.open.get(id);
    if (!entry) return;
    this.open.delete(id);
    this.agent.closeDecision(entry.wireId, 'expired');
  }

  /** Leaving remote mode: every open request is closed on the way out. */
  closeAll(): void {
    for (const id of [...this.open.keys()]) this.closeLocal(id);
  }
}
