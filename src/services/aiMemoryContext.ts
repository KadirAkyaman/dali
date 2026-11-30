import type { AiMemory } from './aiConversationService';

const MAX_MEMORY_ITEMS = 24;
const MAX_MEMORY_CONTEXT_CHARS = 4_800;

/** Builds a bounded prompt context from explicitly saved user memory records. */
export function buildPersistentMemoryContext(memories: readonly AiMemory[]): string[] {
  let remaining = MAX_MEMORY_CONTEXT_CHARS;
  const context: string[] = [];
  for (const memory of memories.slice(0, MAX_MEMORY_ITEMS)) {
    const content = memory.content.trim();
    if (!content || remaining <= 0) continue;
    const bounded = content.slice(0, Math.min(800, remaining));
    context.push(bounded);
    remaining -= bounded.length;
  }
  return context;
}
