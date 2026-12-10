/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import type { Content } from '@google/genai';
import { historyTranscriptParts } from './history-transcript.js';
import {
  gatewayIndependentInput,
  gatewaySideCallInput,
} from './gateway-request.js';

const code = [
  'export function greet(name: string): string {',
  '  const quoted = "hello \\"world\\"";',
  '  return `${quoted}, ${name}\\n`;',
  '}',
].join('\n');

const toolOutput = [
  'src/a.ts:1: import { x } from "./b.js";',
  'C:\\Users\\dev\\project> npm test',
  '  PASS  "quoted" path\\to\\file',
].join('\n');

function sampleHistory(repeat = 1): Content[] {
  const body = Array.from({ length: repeat }, () => code).join('\n');
  const output = Array.from({ length: repeat }, () => toolOutput).join('\n');
  const turns: Content[] = [];
  for (let index = 0; index < 40; index++) {
    turns.push(
      { role: 'user', parts: [{ text: `Change ${index}:\n${body}` }] },
      {
        role: 'model',
        parts: [
          {
            text: 'Private reasoning '.repeat(50),
            thought: true,
            thoughtSignature: 'c2lnbmF0dXJl'.repeat(200),
          },
          { text: `I will run the tests for change ${index}.` },
          {
            functionCall: {
              id: `call-${index}`,
              name: 'run_shell_command',
              args: { command: 'npm test -- "a b"' },
            },
            thoughtSignature: 'c2lnbmF0dXJl'.repeat(200),
          },
        ],
      },
      {
        role: 'user',
        parts: [
          {
            functionResponse: {
              id: `call-${index}`,
              name: 'run_shell_command',
              response: { output },
            },
          },
        ],
      },
    );
  }
  return turns;
}

function transcriptText(contents: Content[]): string {
  return historyTranscriptParts(contents)
    .map((part) => part.text ?? '')
    .join('');
}

describe('historyTranscriptParts', () => {
  it('keeps text and tool output as written, without JSON escapes', () => {
    const text = transcriptText(sampleHistory());
    expect(text).toContain(code);
    expect(text).toContain(toolOutput);
    expect(text).not.toContain('\\"hello');
    expect(text).not.toContain('{\\n');
    expect(text).toContain('[user] Change 0:\nexport function greet');
    expect(text).toContain('[assistant] I will run the tests for change 0.');
    expect(text).toContain(
      '[tool_call run_shell_command] {"command":"npm test -- \\"a b\\""}',
    );
    expect(text).toContain(`[tool_result run_shell_command] ${toolOutput}`);
  });

  it('leaves out reasoning and signatures', () => {
    const parts = historyTranscriptParts(sampleHistory());
    const text = transcriptText(sampleHistory());
    expect(text).not.toContain('Private reasoning');
    expect(text).not.toContain('c2lnbmF0dXJl');
    for (const part of parts) {
      expect(part.thought).toBeUndefined();
      expect(part.thoughtSignature).toBeUndefined();
    }
  });

  it('stays close to the size of the useful content', () => {
    // Messages the size of real file reads and command output.
    const history = sampleHistory(10);
    const useful = history
      .flatMap((content) => content.parts ?? [])
      .reduce((sum, part) => {
        if (part.thought) return sum;
        if (part.text) return sum + part.text.length;
        if (part.functionCall)
          return sum + JSON.stringify(part.functionCall.args).length;
        const output = part.functionResponse?.response?.['output'];
        return sum + (typeof output === 'string' ? output.length : 0);
      }, 0);
    const transcript = transcriptText(history).length;
    expect(transcript / useful).toBeLessThan(1.1);
    expect(JSON.stringify(history).length / useful).toBeGreaterThan(2);
  });

  it('keeps media as its own parts, in order', () => {
    const parts = historyTranscriptParts([
      {
        role: 'user',
        parts: [
          { text: 'look at this' },
          { inlineData: { mimeType: 'image/png', data: 'AAAA' } },
          { text: 'and say what you see' },
        ],
      },
      {
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: 'read_file',
              response: { output: 'Binary content attached.' },
              parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'BBBB' } }],
            } as never,
          },
        ],
      },
    ]);
    expect(parts).toEqual([
      { text: '[user] look at this\n[user_attachment image/png]' },
      { inlineData: { mimeType: 'image/png', data: 'AAAA' } },
      {
        text:
          '\n[user] and say what you see\n\n' +
          '[tool_result read_file] Binary content attached.\n' +
          '[tool_attachment image/jpeg]',
      },
      { inlineData: { mimeType: 'image/jpeg', data: 'BBBB' } },
    ]);
  });

  it('writes errors and extra response fields as text', () => {
    const text = transcriptText([
      {
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: 'edit',
              response: { error: 'file not found', content: 'a\nb' },
            },
          },
        ],
      },
    ]);
    expect(text).toBe(
      '[tool_result edit] error: file not found\n{"content":"a\\nb"}',
    );
  });
});

describe('gateway source material', () => {
  it('sends a history with model turns as one transcript message', () => {
    const [message, ...rest] = gatewayIndependentInput(sampleHistory());
    expect(rest).toEqual([]);
    expect(message.role).toBe('user');
    expect(message.parts).toHaveLength(1);
    expect(message.parts?.[0].text).toMatch(
      /^Source material for this independent task \(conversation transcript\):\n\[user\] Change 0:/,
    );
  });

  it('leaves a plain user prompt as it is', () => {
    const contents: Content[] = [{ role: 'user', parts: [{ text: 'hi' }] }];
    expect(gatewayIndependentInput(contents)).toBe(contents);
  });

  it('puts the transcript before the instruction of a side call', () => {
    const [message] = gatewaySideCallInput(sampleHistory(), 'Reply in JSON.');
    expect(message.parts?.at(-1)).toEqual({ text: 'Reply in JSON.' });
    expect(message.parts?.[0].text).toContain(toolOutput);
  });
});
