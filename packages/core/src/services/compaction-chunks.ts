/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { Content, Part } from '@google/genai';
import { historyMessageParts } from '../providers/history-transcript.js';
import { TOKEN_TO_CHAR_RATIO } from './compactionInputSlimming.js';

/**
 * Splits a history into transcript chunks of at most `maxChunkTokens`
 * (char/4) each, oldest first. A chunk ends at a message boundary when the
 * message fits; a message larger than a chunk is cut inside its text. Media
 * parts count `imageTokenEstimate` and are never cut.
 */
export function splitHistoryIntoTranscriptChunks(
  contents: readonly Content[],
  maxChunkTokens: number,
  imageTokenEstimate: number,
): Part[][] {
  const maxChars = Math.max(
    1,
    Math.floor(maxChunkTokens * TOKEN_TO_CHAR_RATIO),
  );
  const mediaChars = imageTokenEstimate * TOKEN_TO_CHAR_RATIO;
  const partChars = (part: Part) =>
    typeof part.text === 'string' ? part.text.length : mediaChars;
  const chunks: Part[][] = [];
  let current: Part[] = [];
  let currentChars = 0;
  const flush = () => {
    if (current.length > 0) chunks.push(current);
    current = [];
    currentChars = 0;
  };
  const add = (part: Part, chars: number) => {
    if (typeof part.text === 'string') appendText(current, part.text);
    else current.push(part);
    currentChars += chars;
  };

  for (const content of contents) {
    const message = historyMessageParts(content);
    if (message.length === 0) continue;
    const separator = current.length > 0 ? 2 : 0;
    const size = message.reduce((sum, part) => sum + partChars(part), 0);
    if (size <= maxChars) {
      if (currentChars + separator + size > maxChars) flush();
      else if (separator) add({ text: '\n\n' }, separator);
      for (const part of message) add(part, partChars(part));
      continue;
    }
    flush();
    for (const part of message) {
      if (typeof part.text !== 'string') {
        if (currentChars + mediaChars > maxChars) flush();
        add(part, mediaChars);
        continue;
      }
      let text = part.text;
      while (text.length > 0) {
        let room = maxChars - currentChars;
        // Never split a surrogate pair across two chunks.
        if (room < text.length && isHighSurrogate(text.charCodeAt(room - 1)))
          room -= 1;
        if (room <= 0) {
          if (current.length === 0) room = 2;
          else {
            flush();
            continue;
          }
        }
        add({ text: text.slice(0, room) }, Math.min(room, text.length));
        text = text.slice(room);
      }
    }
    // The last piece stays open, so the messages after it fill its chunk.
  }
  flush();
  return chunks;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function appendText(parts: Part[], text: string): void {
  const last = parts[parts.length - 1];
  if (last && typeof last.text === 'string')
    parts[parts.length - 1] = { text: last.text + text };
  else parts.push({ text });
}
