/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { Content, Part } from '@google/genai';

/**
 * A conversation rendered as plain text, for a request that carries it as
 * source material in one user message. Text and tool output go as they are,
 * never re-escaped: a JSON dump of `contents` escapes every quote, backslash
 * and newline of code and repeats the part structure, which inflates a long
 * history well past the window that holds it structured. Reasoning and its
 * signatures are left out; media stays as its own parts, in order.
 */
export function historyTranscriptParts(contents: readonly Content[]): Part[] {
  const parts: Part[] = [];
  for (const content of contents) {
    const rendered = historyMessageParts(content);
    if (rendered.length === 0) continue;
    if (parts.length > 0) appendText(parts, '\n\n');
    for (const part of rendered) {
      if (typeof part.text === 'string') appendText(parts, part.text);
      else parts.push(part);
    }
  }
  return parts;
}

/** One message of the transcript: its text lines, and its media in order. */
export function historyMessageParts(content: Content): Part[] {
  const role = content.role === 'model' ? 'assistant' : 'user';
  const out: Part[] = [];
  const line = (text: string) => {
    if (out.length > 0) appendText(out, '\n');
    appendText(out, text);
  };
  const media = (part: Part, label: string) => {
    line(`[${label} ${mediaDescription(part)}]`);
    out.push(mediaOnly(part));
  };
  for (const part of content.parts ?? []) {
    if (part.thought) continue;
    if (part.functionCall) {
      line(
        `[tool_call ${part.functionCall.name ?? 'unknown'}] ${JSON.stringify(part.functionCall.args ?? {})}`,
      );
    } else if (part.functionResponse) {
      line(
        `[tool_result ${part.functionResponse.name ?? 'unknown'}] ${toolResultText(part.functionResponse.response)}`,
      );
      const nested = (part.functionResponse as { parts?: unknown }).parts;
      if (Array.isArray(nested))
        for (const inner of nested as Part[])
          if (inner.inlineData || inner.fileData)
            media(inner, 'tool_attachment');
          else if (typeof inner.text === 'string' && inner.text.trim())
            line(inner.text);
    } else if (part.inlineData || part.fileData) {
      media(part, `${role}_attachment`);
    } else if (part.executableCode?.code) {
      line(`[${role}_code] ${part.executableCode.code}`);
    } else if (part.codeExecutionResult?.output !== undefined) {
      line(`[tool_result code_execution] ${part.codeExecutionResult.output}`);
    } else if (typeof part.text === 'string' && part.text.trim()) {
      line(`[${role}] ${part.text}`);
    }
  }
  return out;
}

function toolResultText(response: Record<string, unknown> | undefined): string {
  if (!response) return '';
  const output = response['output'];
  const error = response['error'];
  const rest = Object.fromEntries(
    Object.entries(response).filter(
      ([key]) => key !== 'output' && key !== 'error',
    ),
  );
  const pieces: string[] = [];
  if (typeof output === 'string') pieces.push(output);
  else if (output !== undefined) pieces.push(JSON.stringify(output));
  if (typeof error === 'string') pieces.push(`error: ${error}`);
  else if (error !== undefined) pieces.push(`error: ${JSON.stringify(error)}`);
  if (Object.keys(rest).length > 0) pieces.push(JSON.stringify(rest));
  return pieces.join('\n');
}

function mediaDescription(part: Part): string {
  if (part.inlineData) return part.inlineData.mimeType ?? 'data';
  const file = part.fileData;
  return [file?.mimeType, file?.fileUri].filter(Boolean).join(' ') || 'file';
}

/** The media alone: no signature or metadata rides along. */
function mediaOnly(part: Part): Part {
  return part.inlineData
    ? { inlineData: part.inlineData }
    : { fileData: part.fileData };
}

function appendText(parts: Part[], text: string): void {
  const last = parts[parts.length - 1];
  if (last && typeof last.text === 'string' && !last.inlineData)
    parts[parts.length - 1] = { text: last.text + text };
  else parts.push({ text });
}
