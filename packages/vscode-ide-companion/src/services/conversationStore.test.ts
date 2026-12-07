/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import {
  ConversationStore,
  LEGACY_CONVERSATIONS_KEY,
  type Conversation,
} from './conversationStore.js';

let storageDir: string;

function conversation(
  id: string,
  messages: Conversation['messages'] = [],
  createdAt = 1,
): Conversation {
  return { id, title: id, messages, createdAt, updatedAt: createdAt };
}

function user(content: string, timestamp = 1) {
  return { role: 'user' as const, content, timestamp };
}

function assistant(content: string, timestamp = 2) {
  return { role: 'assistant' as const, content, timestamp };
}

function createContext(initialState: Record<string, unknown> = {}) {
  const state = new Map<string, unknown>(Object.entries(initialState));
  const update = vi.fn(async (key: string, value: unknown) => {
    if (value === undefined) {
      state.delete(key);
    } else {
      state.set(key, value);
    }
  });
  const context = {
    globalStorageUri: { fsPath: storageDir },
    globalState: {
      get: vi.fn((key: string, fallback?: unknown) =>
        state.has(key) ? state.get(key) : fallback,
      ),
      update,
    },
  } as unknown as vscode.ExtensionContext;
  return { context, state, update };
}

async function recordFiles(): Promise<string[]> {
  try {
    return await fs.readdir(path.join(storageDir, 'conversations'));
  } catch {
    return [];
  }
}

describe('ConversationStore', () => {
  beforeEach(async () => {
    storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'conv-store-'));
  });

  afterEach(async () => {
    await fs.rm(storageDir, { recursive: true, force: true });
  });

  it('keeps conversation payloads out of globalState', async () => {
    const { context, state, update } = createContext({ otherFlag: true });
    const store = new ConversationStore(context);

    const created = await store.createConversation();
    await store.addMessage(created.id, user('x'.repeat(1024 * 1024)));
    await store.addMessage(created.id, assistant('done'));

    expect(update).not.toHaveBeenCalled();
    expect([...state.keys()]).toEqual(['otherFlag']);
    expect(await recordFiles()).toHaveLength(1);

    const reopened = new ConversationStore(createContext().context);
    const restored = await reopened.getConversation(created.id);
    expect(restored?.messages.map((m) => m.content)).toEqual([
      'x'.repeat(1024 * 1024),
      'done',
    ]);
  });

  it('keeps an empty new conversation in memory until its first message', async () => {
    const { context } = createContext();
    const store = new ConversationStore(context);

    await store.createConversation();
    await store.createConversation();
    const first = await store.createConversation();

    expect(await recordFiles()).toEqual([]);
    expect(await store.getConversation(first.id)).toMatchObject({
      id: first.id,
      messages: [],
    });

    await store.addMessage(first.id, user('hello'));
    expect(await recordFiles()).toHaveLength(1);
  });

  it('writes one file per conversation and only touches the changed one', async () => {
    const { context } = createContext();
    const store = new ConversationStore(context);
    await store.upsertConversation(conversation('a', [user('a')]));
    await store.upsertConversation(conversation('b', [user('b')]));
    const files = await recordFiles();
    expect(files).toHaveLength(2);

    const statBefore = await Promise.all(
      files.map((f) => fs.readFile(path.join(storageDir, 'conversations', f))),
    );
    await store.addMessage('a', assistant('reply'));
    const statAfter = await Promise.all(
      files.map((f) => fs.readFile(path.join(storageDir, 'conversations', f))),
    );
    const changed = statBefore.filter(
      (before, i) => !before.equals(statAfter[i]!),
    );
    expect(changed).toHaveLength(1);
  });

  it('migrates legacy records and then removes the legacy key', async () => {
    const legacy = [
      conversation('legacy-1', [user('one'), assistant('two')]),
      conversation('legacy-empty'),
    ];
    const { context, state } = createContext({
      [LEGACY_CONVERSATIONS_KEY]: legacy,
      otherFlag: 'kept',
    });
    const store = new ConversationStore(context);

    expect(await store.getConversation('legacy-1')).toEqual(legacy[0]);
    // An empty legacy record may be a first turn being edited; keep it.
    expect(await store.getConversation('legacy-empty')).toEqual(legacy[1]);
    expect(state.has(LEGACY_CONVERSATIONS_KEY)).toBe(false);
    expect(state.get('otherFlag')).toBe('kept');
  });

  it('never overwrites an existing record during a migration retry', async () => {
    const seeding = new ConversationStore(createContext().context);
    await seeding.upsertConversation(
      conversation('shared', [user('newer'), assistant('on disk')]),
    );

    const { context, state } = createContext({
      [LEGACY_CONVERSATIONS_KEY]: [conversation('shared', [user('older')])],
    });
    const store = new ConversationStore(context);

    const restored = await store.getConversation('shared');
    expect(restored?.messages.map((m) => m.content)).toEqual([
      'newer',
      'on disk',
    ]);
    expect(state.has(LEGACY_CONVERSATIONS_KEY)).toBe(false);
  });

  it('keeps the legacy key when the migration fails, and retries later', async () => {
    const legacy = [conversation('legacy-1', [user('one')])];
    const { context, state } = createContext({
      [LEGACY_CONVERSATIONS_KEY]: legacy,
    });
    // A file where the records directory belongs makes every write fail.
    await fs.writeFile(path.join(storageDir, 'conversations'), 'blocker');
    const store = new ConversationStore(context);

    // History stays readable from the legacy value while it is kept.
    expect(await store.getConversation('legacy-1')).toEqual(legacy[0]);
    expect(state.get(LEGACY_CONVERSATIONS_KEY)).toEqual(legacy);
    expect(await recordFiles()).toEqual([]);

    await fs.rm(path.join(storageDir, 'conversations'));
    expect(await store.getConversation('legacy-1')).toEqual(legacy[0]);
    expect(state.has(LEGACY_CONVERSATIONS_KEY)).toBe(false);
  });

  it('replaceMessages replaces messages with cloned entries', async () => {
    const replacement = [user('replacement', 3)];
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(
      conversation('conversation-1', [user('original')]),
    );

    await expect(
      store.replaceMessages('conversation-1', replacement),
    ).resolves.toBe(true);

    const stored = await store.getConversation('conversation-1');
    expect(stored?.messages).toEqual(replacement);
    expect(stored?.messages[0]).not.toBe(replacement[0]);
  });

  it('replaceMessages returns false when the conversation is missing', async () => {
    const store = new ConversationStore(createContext().context);

    await expect(store.replaceMessages('missing', [])).resolves.toBe(false);
    expect(await recordFiles()).toEqual([]);
  });

  it('renameConversationId moves a stored conversation and the current id', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(
      conversation('conversation-1', [user('first')]),
    );
    store.setCurrentConversationId('conversation-1');

    await expect(
      store.renameConversationId('conversation-1', 'session-1'),
    ).resolves.toBe(true);

    expect(await store.getConversation('conversation-1')).toBeNull();
    expect((await store.getConversation('session-1'))?.messages).toEqual([
      user('first'),
    ]);
    expect(store.getCurrentConversationId()).toBe('session-1');
    expect(await recordFiles()).toHaveLength(1);
  });

  it('renameConversationId keeps an empty draft in memory', async () => {
    const store = new ConversationStore(createContext().context);
    const draft = await store.createConversation();

    await expect(
      store.renameConversationId(draft.id, 'session-1'),
    ).resolves.toBe(true);

    expect(await store.getConversation(draft.id)).toBeNull();
    expect(await store.getConversation('session-1')).not.toBeNull();
    expect(store.getCurrentConversationId()).toBe('session-1');
    expect(await recordFiles()).toEqual([]);
  });

  it('renameConversationId returns false when the target id already exists', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(conversation('conversation-1', [user('a')]));
    await store.upsertConversation(conversation('session-1', [user('b')]));

    await expect(
      store.renameConversationId('conversation-1', 'session-1'),
    ).resolves.toBe(false);

    const all = await store.getAllConversations();
    expect(all.map((c) => c.id).sort()).toEqual([
      'conversation-1',
      'session-1',
    ]);
  });

  it('upsertConversation inserts a missing conversation with cloned messages', async () => {
    const messages = [user('first')];
    const store = new ConversationStore(createContext().context);

    await store.upsertConversation(conversation('session-1', messages));

    const stored = await store.getConversation('session-1');
    expect(stored?.messages).toEqual(messages);
    expect(stored?.messages[0]).not.toBe(messages[0]);
    expect(store.getCurrentConversationId()).toBe('session-1');
  });

  it('upsertConversation replaces an existing conversation', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(conversation('session-1', [user('old')]));

    await store.upsertConversation({
      ...conversation('session-1', [assistant('new')]),
      title: 'New',
    });

    const all = await store.getAllConversations();
    expect(all).toHaveLength(1);
    expect(all[0]?.title).toBe('New');
    expect(all[0]?.messages).toEqual([assistant('new')]);
  });

  it('truncateFromUserTurn keeps an emptied stored conversation for rollback', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(
      conversation('conversation-1', [user('first'), assistant('reply')]),
    );

    await expect(store.truncateFromUserTurn('conversation-1', 0)).resolves.toBe(
      true,
    );
    expect(await store.getConversation('conversation-1')).toMatchObject({
      messages: [],
    });

    const snapshot = [user('first'), assistant('reply')];
    await expect(
      store.replaceMessages('conversation-1', snapshot),
    ).resolves.toBe(true);
    const reopened = new ConversationStore(createContext().context);
    expect(
      (await reopened.getConversation('conversation-1'))?.messages,
    ).toEqual(snapshot);
  });

  it('truncateFromUserTurn truncates from the matching user turn', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(
      conversation('conversation-1', [
        user('first', 1),
        assistant('reply', 2),
        user('second', 3),
        assistant('second reply', 4),
      ]),
    );

    await expect(store.truncateFromUserTurn('conversation-1', 1)).resolves.toBe(
      true,
    );

    expect((await store.getConversation('conversation-1'))?.messages).toEqual([
      user('first', 1),
      assistant('reply', 2),
    ]);
  });

  it('truncateFromUserTurn returns false when the target turn is missing', async () => {
    const store = new ConversationStore(createContext().context);
    const messages = [user('first'), assistant('reply')];
    await store.upsertConversation(conversation('conversation-1', messages));

    await expect(store.truncateFromUserTurn('conversation-1', 4)).resolves.toBe(
      false,
    );
    expect((await store.getConversation('conversation-1'))?.messages).toEqual(
      messages,
    );
  });

  it('deleteConversation removes the record and clears the current id', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(conversation('session-1', [user('a')]));

    await store.deleteConversation('session-1');

    expect(await store.getConversation('session-1')).toBeNull();
    expect(store.getCurrentConversationId()).toBeNull();
    expect(await recordFiles()).toEqual([]);
  });

  it('moves a malformed record aside instead of overwriting it', async () => {
    const store = new ConversationStore(createContext().context);
    await store.upsertConversation(conversation('session-1', [user('a')]));
    const [file] = await recordFiles();
    await fs.writeFile(path.join(storageDir, 'conversations', file!), '{');

    expect(await store.getConversation('session-1')).toBeNull();
    await store.upsertConversation(conversation('session-1', [user('b')]));

    const files = await recordFiles();
    const aside = files.filter((name) => name.endsWith('.corrupt'));
    expect(aside).toHaveLength(1);
    expect(
      await fs.readFile(
        path.join(storageDir, 'conversations', aside[0]!),
        'utf-8',
      ),
    ).toBe('{');
    expect((await store.getConversation('session-1'))?.messages).toEqual([
      user('b'),
    ]);
  });

  it('serializes updates from two stores over the same directory', async () => {
    const first = new ConversationStore(createContext().context);
    const second = new ConversationStore(createContext().context);
    await first.upsertConversation(conversation('shared', [user('start')]));

    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        (i % 2 === 0 ? first : second).addMessage(
          'shared',
          assistant(`m${i}`, i),
        ),
      ),
    );

    const stored = await first.getConversation('shared');
    expect(stored?.messages).toHaveLength(11);
  });

  it('migrates once for every store over the same directory', async () => {
    const legacy = [conversation('legacy-1', [user('one')])];
    const a = createContext({ [LEGACY_CONVERSATIONS_KEY]: legacy });
    const b = createContext({ [LEGACY_CONVERSATIONS_KEY]: legacy });
    const first = new ConversationStore(a.context);
    const second = new ConversationStore(b.context);

    await first.addMessage('legacy-1', assistant('newer'));
    const restored = await second.getConversation('legacy-1');

    expect(restored?.messages.map((m) => m.content)).toEqual(['one', 'newer']);
  });

  it('drops the empty draft a new conversation replaces', async () => {
    const store = new ConversationStore(createContext().context);
    const abandoned = await store.createConversation();
    const kept = await store.createConversation();

    expect(await store.getConversation(abandoned.id)).toBeNull();
    expect(await store.getConversation(kept.id)).not.toBeNull();
  });

  it('lists legacy records while the migration has not succeeded', async () => {
    const legacy = [conversation('legacy-1', [user('one')])];
    const { context } = createContext({ [LEGACY_CONVERSATIONS_KEY]: legacy });
    await fs.writeFile(path.join(storageDir, 'conversations'), 'blocker');
    const store = new ConversationStore(context);

    expect((await store.getAllConversations()).map((c) => c.id)).toEqual([
      'legacy-1',
    ]);
  });
});
