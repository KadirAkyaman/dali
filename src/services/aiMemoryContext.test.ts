import { describe, expect, it } from 'vitest';
import { AiMemory } from './aiConversationService';
import { buildPersistentMemoryContext } from './aiMemoryContext';

const memory = (id: string, content: string): AiMemory => ({
  id, content, source: 'user', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z',
});

describe('buildPersistentMemoryContext', () => {
  it('preserves saved preferences as direct context without depending on semantic retrieval', () => {
    expect(buildPersistentMemoryContext([memory('name', 'Kullanıcıya Deniz diye hitap et.')]))
      .toEqual(['Kullanıcıya Deniz diye hitap et.']);
  });

  it('bounds memory count and total context size', () => {
    const items = Array.from({ length: 30 }, (_, index) => memory(String(index), 'x'.repeat(500)));
    const context = buildPersistentMemoryContext(items);
    expect(context.length).toBeLessThanOrEqual(24);
    expect(context.join('').length).toBeLessThanOrEqual(4_800);
  });
});
