import { invoke, isTauri } from '@tauri-apps/api/core';
import { AiAssistantSettings } from '../types/settings';

export interface AiConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  summary?: string;
  summary_message_count?: number;
}

export interface AiMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
  sources?: AiSearchSource[];
}

export interface AiSearchSource {
  id: string;
  source_type: string;
  source_id: string;
  title: string;
  content: string;
  score: number;
  semantic_search?: boolean;
}

export interface AiIndexDocument {
  id: string;
  source_type: string;
  source_id: string;
  chunk_index: number;
  title: string;
  content: string;
  updated_at: string;
}

export interface AiMemory {
  id: string;
  content: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface AiBackupState {
  conversations: AiConversation[];
  messages: AiMessage[];
  memories: AiMemory[];
}

interface LocalState {
  conversations: AiConversation[];
  messages: AiMessage[];
}

const LOCAL_KEY = 'dali_ai_conversations_v1';
const LOCAL_MEMORY_KEY = 'dali_ai_memories_v1';

function readLocalMemories(): AiMemory[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_MEMORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function readLocal(): LocalState {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    };
  } catch {
    return { conversations: [], messages: [] };
  }
}

function writeLocal(value: LocalState): void {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(value));
}

function comparableMemoryContent(content: string): string {
  return content.normalize('NFKC').toLocaleLowerCase('tr-TR').trim().split(/\s+/).join(' ');
}

export const aiConversationService = {
  list(): Promise<AiConversation[]> {
    if (isTauri()) return invoke('ai_list_conversations');
    return Promise.resolve(readLocal().conversations.sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
  },

  async search(query: string): Promise<AiConversation[]> {
    const normalized = query.trim();
    if (!normalized) return this.list();
    if (isTauri()) return invoke('ai_search_conversations', { query: normalized });
    const state = readLocal();
    const terms = [...new Set(normalized.toLocaleLowerCase('tr-TR').split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 1))];
    if (terms.length === 0) return [];
    const messageContentById = new Map<string, string>();
    for (const message of state.messages) {
      messageContentById.set(message.conversation_id, `${messageContentById.get(message.conversation_id) || ''}\n${message.content.toLocaleLowerCase('tr-TR')}`);
    }
    return state.conversations
      .filter((item) => {
        const searchable = `${item.title}\n${item.summary || ''}\n${messageContentById.get(item.id) || ''}`.toLocaleLowerCase('tr-TR');
        return terms.every((term) => searchable.includes(term));
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },

  create(conversation: AiConversation): Promise<void> {
    if (isTauri()) return invoke('ai_create_conversation', { conversation });
    const state = readLocal();
    state.conversations.unshift(conversation);
    writeLocal(state);
    return Promise.resolve();
  },

  rename(id: string, title: string): Promise<void> {
    const updatedAt = new Date().toISOString();
    if (isTauri()) return invoke('ai_rename_conversation', { id, title, updatedAt });
    const state = readLocal();
    state.conversations = state.conversations.map((item) =>
      item.id === id ? { ...item, title: title.trim(), updated_at: updatedAt } : item
    );
    writeLocal(state);
    return Promise.resolve();
  },

  updateSummary(id: string, summary: string, messageCount: number): Promise<void> {
    const cleanSummary = summary.trim().slice(0, 12_000);
    if (isTauri()) return invoke('ai_update_conversation_summary', { id, summary: cleanSummary, summaryMessageCount: messageCount });
    const state = readLocal();
    state.conversations = state.conversations.map((item) => item.id === id
      ? { ...item, summary: cleanSummary, summary_message_count: messageCount }
      : item);
    writeLocal(state);
    return Promise.resolve();
  },

  delete(id: string): Promise<void> {
    if (isTauri()) return invoke('ai_delete_conversation', { id });
    const state = readLocal();
    state.conversations = state.conversations.filter((item) => item.id !== id);
    state.messages = state.messages.filter((item) => item.conversation_id !== id);
    writeLocal(state);
    return Promise.resolve();
  },

  messages(conversationId: string): Promise<AiMessage[]> {
    if (isTauri()) return invoke('ai_list_messages', { conversationId });
    return Promise.resolve(readLocal().messages.filter((item) => item.conversation_id === conversationId));
  },

  saveMessage(message: AiMessage): Promise<void> {
    if (isTauri()) return invoke('ai_save_message', { message });
    const state = readLocal();
    const index = state.messages.findIndex((item) => item.id === message.id);
    if (index >= 0) state.messages[index] = message;
    else state.messages.push(message);
    state.conversations = state.conversations.map((item) => ({
      ...item,
      updated_at: item.id === message.conversation_id ? message.created_at : item.updated_at,
      title:
        item.id === message.conversation_id && item.title === 'Yeni sohbet' && message.role === 'user'
          ? message.content.trim().slice(0, 72)
          : item.title,
    }));
    writeLocal(state);
    return Promise.resolve();
  },
};

export const aiMemoryService = {
  list(): Promise<AiMemory[]> {
    if (isTauri()) return invoke('ai_list_memories');
    return Promise.resolve(readLocalMemories());
  },

  async save(memory: AiMemory, settings: AiAssistantSettings): Promise<boolean> {
    let memoryToSave = memory;
    if (memory.source === 'chat') {
      const normalized = comparableMemoryContent(memory.content);
      const duplicate = (await this.list()).find((item) => comparableMemoryContent(item.content) === normalized);
      if (duplicate) {
        memoryToSave = { ...memory, id: duplicate.id, source: duplicate.source, created_at: duplicate.created_at };
      }
    }
    if (!isTauri()) {
      const items = readLocalMemories();
      const index = items.findIndex((item) => item.id === memoryToSave.id);
      if (index >= 0) items[index] = memoryToSave;
      else items.unshift(memoryToSave);
      localStorage.setItem(LOCAL_MEMORY_KEY, JSON.stringify(items));
      return false;
    }
    await invoke('ai_save_memory', { memory: memoryToSave });
    return this.index(memoryToSave, settings);
  },

  async index(memory: AiMemory, settings: AiAssistantSettings): Promise<boolean> {
    if (!isTauri()) return false;
    try {
      await invoke('ai_index_memory', {
        endpoint: settings.provider === 'ollama' ? settings.endpoint : 'http://localhost:11434',
        embeddingModel: settings.embedding_model || 'bge-m3',
        memory,
      });
      return true;
    } catch {
      return false;
    }
  },

  async delete(id: string): Promise<void> {
    if (isTauri()) {
      await invoke('ai_delete_memory', { id });
      return;
    }
    localStorage.setItem(LOCAL_MEMORY_KEY, JSON.stringify(readLocalMemories().filter((item) => item.id !== id)));
  },
};

export const aiBackupService = {
  async exportState(): Promise<AiBackupState> {
    const conversations = await aiConversationService.list();
    const messages = (await Promise.all(conversations.map((item) => aiConversationService.messages(item.id)))).flat();
    const memories = await aiMemoryService.list();
    return { conversations, messages, memories };
  },

  async importState(value: unknown, settings?: AiAssistantSettings): Promise<boolean> {
    const backup = value && typeof value === 'object' ? value as Partial<AiBackupState> : {};
    const state: AiBackupState = {
      conversations: Array.isArray(backup.conversations) ? backup.conversations : [],
      messages: Array.isArray(backup.messages) ? backup.messages : [],
      memories: Array.isArray(backup.memories) ? backup.memories : [],
    };
    if (isTauri()) {
      await invoke('ai_import_backup_state', { backup: state });
      return settings ? this.rebuildMemoryIndex(settings) : false;
    }
    writeLocal({ conversations: state.conversations, messages: state.messages });
    localStorage.setItem(LOCAL_MEMORY_KEY, JSON.stringify(state.memories));
    return false;
  },

  async rebuildMemoryIndex(settings: AiAssistantSettings): Promise<boolean> {
    if (!isTauri()) return false;
    try {
      await invoke<number>('ai_reindex_memories', {
        endpoint: settings.provider === 'ollama' ? settings.endpoint : 'http://localhost:11434',
        embeddingModel: settings.embedding_model || 'bge-m3',
      });
      return true;
    } catch {
      return false;
    }
  },
};
