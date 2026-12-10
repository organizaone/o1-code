/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import type { Content, Part } from '@google/genai';
import { splitHistoryIntoTranscriptChunks } from './compaction-chunks.js';

const chars = (chunk: Part[]) =>
  chunk.reduce(
    (sum, part) =>
      sum + (typeof part.text === 'string' ? part.text.length : 100 * 4),
    0,
  );
const text = (chunks: Part[][]) =>
  chunks.map((chunk) => chunk.map((part) => part.text ?? '').join(''));

describe('splitHistoryIntoTranscriptChunks', () => {
  it('packs whole messages, oldest first, within the size', () => {
    const history: Content[] = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' : 'model',
      parts: [{ text: `message ${index} `.padEnd(300, '.') }],
    }));
    const chunks = splitHistoryIntoTranscriptChunks(history, 250, 100);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chars(chunk)).toBeLessThanOrEqual(1000);
    const joined = text(chunks).join('');
    for (let index = 0; index < 10; index++)
      expect(joined.indexOf(`message ${index} `)).toBeGreaterThan(
        index === 0 ? -1 : joined.indexOf(`message ${index - 1} `),
      );
    // No message is cut when it fits a chunk.
    for (const chunk of text(chunks))
      expect(
        chunk.match(/message \d+ \.+/g)?.every((m) => m.length >= 290),
      ).toBe(true);
  });

  it('cuts a message larger than a chunk and fills its last piece', () => {
    const chunks = splitHistoryIntoTranscriptChunks(
      [
        { role: 'user', parts: [{ text: 'x'.repeat(2_500) }] },
        { role: 'model', parts: [{ text: 'short answer' }] },
      ],
      250,
      100,
    );
    expect(chunks).toHaveLength(3);
    for (const chunk of chunks) expect(chars(chunk)).toBeLessThanOrEqual(1000);
    expect(text(chunks)[2]).toContain('[assistant] short answer');
    expect(text(chunks).join('').replace(/[^x]/g, '')).toHaveLength(2_500);
  });

  it('never cuts media and leaves out reasoning', () => {
    const chunks = splitHistoryIntoTranscriptChunks(
      [
        {
          role: 'model',
          parts: [{ text: 'thinking', thought: true }, { text: 'answer' }],
        },
        {
          role: 'user',
          parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }],
        },
      ],
      10_000,
      100,
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContainEqual({
      inlineData: { mimeType: 'image/png', data: 'AAAA' },
    });
    expect(text(chunks)[0]).not.toContain('thinking');
  });

  it('keeps a surrogate pair in one chunk', () => {
    const chunks = splitHistoryIntoTranscriptChunks(
      [{ role: 'user', parts: [{ text: '😀'.repeat(300) }] }],
      50,
      100,
    );
    const lone = (code: number) => code >= 0xd800 && code <= 0xdfff;
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of text(chunks)) {
      expect(
        lone(chunk.charCodeAt(chunk.length - 1)) &&
          chunk.charCodeAt(chunk.length - 1) <= 0xdbff,
      ).toBe(false);
      expect(
        chunk.charCodeAt(0) >= 0xdc00 && chunk.charCodeAt(0) <= 0xdfff,
      ).toBe(false);
    }
    expect(text(chunks).join('')).toContain('😀'.repeat(300));
  });
});
