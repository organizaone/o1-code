/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { atomicWriteFile } from '@organizaone/o1-code-core/atomicFileWrite';
import { logger } from '../utils/logger.js';
import type * as vscode from 'vscode';
import type { ChatMessage } from './o1codeAgentManager.js';

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

/** globalState key that held every conversation in one value before. */
export const LEGACY_CONVERSATIONS_KEY = 'conversations';
const CONVERSATIONS_DIR = 'conversations';
const RECORD_FILE_MODE = 0o600;

function cloneConversation(conversation: Conversation): Conversation {
  return {
    ...conversation,
    messages: conversation.messages.map((message) => ({ ...message })),
  };
}

function isConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<Conversation>;
  return typeof record.id === 'string' && Array.isArray(record.messages);
}

function isMissingFile(error: unknown): boolean {
  const code =
    error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/**
 * Keeps each conversation in its own file under the extension's global
 * storage directory. A single globalState value rewritten on every message
 * grows without bound (it reached tens of megabytes) and slows every
 * extension state write, so only unrelated flags stay in globalState.
 *
 * A conversation created with no messages stays in memory until its first
 * message, so opening empty chats leaves nothing on disk.
 */
interface DirectoryState {
  queue: Promise<unknown>;
  migrated: boolean;
}

/**
 * Every chat surface builds its own store over the same directory, so the
 * queue and the migration state are shared per directory: otherwise one
 * store's read-modify-write could overwrite another's update, and a late
 * migration could replace a record another store had already changed.
 */
const directoryStates = new Map<string, DirectoryState>();

export class ConversationStore {
  private readonly context: vscode.ExtensionContext;
  private readonly drafts = new Map<string, Conversation>();
  private currentConversationId: string | null = null;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
  }

  private get shared(): DirectoryState {
    const key = this.directory;
    let state = directoryStates.get(key);
    if (!state) {
      state = { queue: Promise.resolve(), migrated: false };
      directoryStates.set(key, state);
    }
    return state;
  }

  private get migrated(): boolean {
    return this.shared.migrated;
  }

  async createConversation(title: string = 'New Chat'): Promise<Conversation> {
    this.dropAbandonedDraft();
    const now = Date.now();
    const conversation: Conversation = {
      id: `conv_${now}_${Math.random().toString(36).slice(2, 11)}`,
      title,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    this.drafts.set(conversation.id, conversation);
    this.currentConversationId = conversation.id;
    return cloneConversation(conversation);
  }

  async getAllConversations(): Promise<Conversation[]> {
    return this.run(async () => {
      const stored = await this.readAllRecords();
      const ids = new Set(stored.map((conversation) => conversation.id));
      const legacy = this.migrated ? [] : this.legacyRecords();
      const extra = [...legacy, ...this.drafts.values()].filter((c) => {
        if (ids.has(c.id)) {
          return false;
        }
        ids.add(c.id);
        return true;
      });
      return [...stored, ...extra].map(cloneConversation);
    });
  }

  async getConversation(id: string): Promise<Conversation | null> {
    return this.run(async () => {
      const conversation = await this.load(id);
      return conversation ? cloneConversation(conversation) : null;
    });
  }

  async addMessage(
    conversationId: string,
    message: ChatMessage,
  ): Promise<void> {
    await this.run(async () => {
      const conversation = await this.load(conversationId);
      if (!conversation) {
        logger.warn(
          '[ConversationStore] addMessage: conversation not found:',
          conversationId,
        );
        return;
      }
      conversation.messages.push({ ...message });
      conversation.updatedAt = Date.now();
      await this.save(conversation);
    });
  }

  async replaceMessages(
    conversationId: string,
    messages: ChatMessage[],
  ): Promise<boolean> {
    return this.run(async () => {
      const conversation = await this.load(conversationId);
      if (!conversation) {
        logger.warn(
          '[ConversationStore] replaceMessages: conversation not found:',
          conversationId,
        );
        return false;
      }

      conversation.messages = messages.map((message) => ({ ...message }));
      conversation.updatedAt = Date.now();
      await this.save(conversation);
      return true;
    });
  }

  async renameConversationId(
    fromConversationId: string,
    toConversationId: string,
  ): Promise<boolean> {
    if (fromConversationId === toConversationId) {
      return true;
    }

    return this.run(async () => {
      const source = await this.load(fromConversationId);
      if (!source) {
        logger.warn(
          '[ConversationStore] renameConversationId: source conversation not found:',
          fromConversationId,
        );
        return false;
      }

      if (await this.load(toConversationId)) {
        logger.warn(
          '[ConversationStore] renameConversationId: target conversation already exists:',
          toConversationId,
        );
        return false;
      }

      const renamed: Conversation = {
        ...source,
        id: toConversationId,
        updatedAt: Date.now(),
      };
      if (this.drafts.has(fromConversationId)) {
        if (renamed.messages.length === 0) {
          this.drafts.set(toConversationId, renamed);
        } else {
          await this.writeRecord(renamed);
        }
        this.drafts.delete(fromConversationId);
      } else {
        // Write the new record before removing the old one, so a failure in
        // between leaves a duplicate rather than losing the conversation.
        await this.writeRecord(renamed);
        await this.removeRecord(fromConversationId);
      }

      if (this.currentConversationId === fromConversationId) {
        this.currentConversationId = toConversationId;
      }
      return true;
    });
  }

  async upsertConversation(conversation: Conversation): Promise<void> {
    await this.run(async () => {
      const stored = cloneConversation(conversation);
      const keepAsDraft =
        stored.messages.length === 0 &&
        (this.drafts.has(stored.id) ||
          (await this.readRecord(stored.id)) === null);
      if (keepAsDraft) {
        this.drafts.set(stored.id, stored);
      } else {
        await this.writeRecord(stored);
        this.drafts.delete(stored.id);
      }
      this.currentConversationId = conversation.id;
    });
  }

  async truncateFromUserTurn(
    conversationId: string,
    targetTurnIndex: number,
  ): Promise<boolean> {
    return this.run(async () => {
      const conversation = await this.load(conversationId);

      if (!conversation) {
        logger.warn(
          '[ConversationStore] truncateFromUserTurn: conversation not found:',
          conversationId,
        );
        return false;
      }

      let userTurnIndex = 0;
      let truncateAt = -1;
      for (let i = 0; i < conversation.messages.length; i++) {
        if (conversation.messages[i]?.role !== 'user') {
          continue;
        }

        if (userTurnIndex === targetTurnIndex) {
          truncateAt = i;
          break;
        }
        userTurnIndex += 1;
      }

      if (truncateAt < 0) {
        logger.warn(
          '[ConversationStore] truncateFromUserTurn: target turn not found:',
          targetTurnIndex,
        );
        return false;
      }

      conversation.messages = conversation.messages.slice(0, truncateAt);
      conversation.updatedAt = Date.now();
      await this.save(conversation);
      return true;
    });
  }

  async deleteConversation(id: string): Promise<void> {
    await this.run(async () => {
      this.drafts.delete(id);
      await this.removeRecord(id);
    });

    if (this.currentConversationId === id) {
      this.currentConversationId = null;
    }
  }

  getCurrentConversationId(): string | null {
    return this.currentConversationId;
  }

  setCurrentConversationId(id: string): void {
    this.currentConversationId = id;
  }

  /** The empty draft a new conversation replaces has nothing to keep. */
  private dropAbandonedDraft(): void {
    const current = this.currentConversationId;
    if (current && this.drafts.get(current)?.messages.length === 0) {
      this.drafts.delete(current);
    }
  }

  /**
   * Runs store operations one at a time, after the legacy migration, so a
   * read-modify-write of one record never interleaves with another.
   */
  private run<T>(operation: () => Promise<T>): Promise<T> {
    const shared = this.shared;
    const result = shared.queue.then(async () => {
      await this.migrateLegacyState();
      return operation();
    });
    shared.queue = result.catch(() => undefined);
    return result;
  }

  private get directory(): string {
    return path.join(this.context.globalStorageUri.fsPath, CONVERSATIONS_DIR);
  }

  private recordPath(id: string): string {
    // Hash the id: it comes from the agent and may hold characters a file
    // name cannot, and two ids differing only in case must not collide on a
    // case-insensitive file system.
    const name = createHash('sha256').update(id).digest('hex');
    return path.join(this.directory, `${name}.json`);
  }

  /** Returns a copy, so a failed save leaves the stored state untouched. */
  private async load(id: string): Promise<Conversation | null> {
    const draft = this.drafts.get(id);
    if (draft) {
      return cloneConversation(draft);
    }
    const record = await this.readRecord(id);
    if (record || this.migrated) {
      return record;
    }
    // The migration failed this time; history must stay reachable.
    const legacy = this.legacyRecords().find((c) => c.id === id);
    return legacy ? cloneConversation(legacy) : null;
  }

  private legacyRecords(): Conversation[] {
    const legacy = this.context.globalState.get<unknown>(
      LEGACY_CONVERSATIONS_KEY,
    );
    return Array.isArray(legacy) ? legacy.filter(isConversation) : [];
  }

  /** A draft stays in memory until it has a message to persist. */
  private async save(conversation: Conversation): Promise<void> {
    if (
      this.drafts.has(conversation.id) &&
      conversation.messages.length === 0
    ) {
      this.drafts.set(conversation.id, conversation);
      return;
    }
    await this.writeRecord(conversation);
    this.drafts.delete(conversation.id);
  }

  private async readRecord(id: string): Promise<Conversation | null> {
    let content: string;
    try {
      content = await fs.readFile(this.recordPath(id), 'utf-8');
    } catch (error) {
      if (isMissingFile(error)) {
        return null;
      }
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = undefined;
    }
    if (!isConversation(parsed) || parsed.id !== id) {
      await this.quarantineRecord(id);
      return null;
    }
    return parsed;
  }

  /**
   * Moves an unreadable record aside rather than letting the next write
   * replace it, so its content can still be recovered by hand.
   */
  private async quarantineRecord(id: string): Promise<void> {
    const file = this.recordPath(id);
    const aside = `${file}.${Date.now()}.corrupt`;
    try {
      await fs.rename(file, aside);
      logger.warn(
        '[ConversationStore] Moved an unreadable record aside:',
        id,
        aside,
      );
    } catch (error) {
      logger.warn(
        '[ConversationStore] Could not move an unreadable record aside:',
        id,
      );
      logger.warn(error);
      throw error;
    }
  }

  private async readAllRecords(): Promise<Conversation[]> {
    let names: string[];
    try {
      names = await fs.readdir(this.directory);
    } catch (error) {
      if (isMissingFile(error)) {
        return [];
      }
      throw error;
    }
    const conversations: Conversation[] = [];
    for (const name of names) {
      if (!name.endsWith('.json')) {
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(
          await fs.readFile(path.join(this.directory, name), 'utf-8'),
        );
        if (isConversation(parsed)) {
          conversations.push(parsed);
        }
      } catch (error) {
        logger.warn('[ConversationStore] Skipping unreadable record:', name);
        logger.warn(error);
      }
    }
    return conversations.sort((a, b) => a.createdAt - b.createdAt);
  }

  private async writeRecord(conversation: Conversation): Promise<void> {
    await fs.mkdir(this.directory, { recursive: true });
    await atomicWriteFile(
      this.recordPath(conversation.id),
      JSON.stringify(conversation),
      { mode: RECORD_FILE_MODE },
    );
  }

  private async removeRecord(id: string): Promise<void> {
    try {
      await fs.unlink(this.recordPath(id));
    } catch (error) {
      if (!isMissingFile(error)) {
        throw error;
      }
    }
  }

  /**
   * Moves conversations out of the legacy globalState value. A record that
   * already has a file keeps it, since the file may be newer. The legacy
   * value is removed only after every record is on disk; a failure leaves it
   * in place and the next store operation tries again.
   */
  private async migrateLegacyState(): Promise<void> {
    if (this.migrated) {
      return;
    }
    const legacy = this.context.globalState.get<unknown>(
      LEGACY_CONVERSATIONS_KEY,
    );
    if (legacy === undefined) {
      // Not cached: a profile with no legacy value now is cheap to re-check.
      return;
    }

    try {
      for (const record of this.legacyRecords()) {
        if ((await this.readRecord(record.id)) === null) {
          await this.writeRecord(cloneConversation(record));
        }
      }
      await this.context.globalState.update(
        LEGACY_CONVERSATIONS_KEY,
        undefined,
      );
      this.shared.migrated = true;
    } catch (error) {
      logger.error(
        '[ConversationStore] Failed to migrate conversations out of globalState; will retry:',
        error,
      );
    }
  }
}
