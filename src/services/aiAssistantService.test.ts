import { describe, it, expect, vi } from 'vitest';
import {
  extractTasksFromNoteWithAi,
  breakdownTaskWithAi,
  draftWeeklySummaryWithAi,
} from './aiAssistantService';
import { AiAssistantSettings } from '../types/settings';

const ENABLED_SETTINGS: AiAssistantSettings = {
  enabled: true,
  provider: 'ollama',
  endpoint: 'http://localhost:11434',
  model: 'llama3.1:8b',
  api_key: '',
};

describe('aiAssistantService', () => {
  it('throws clear error when AI assistant is disabled', async () => {
    await expect(
      extractTasksFromNoteWithAi('Toplantı notu', { ...ENABLED_SETTINGS, enabled: false })
    ).rejects.toThrow(/devre dışı/i);
  });

  it('extracts clean action task lines from note content via transport', async () => {
    const mockTransport = vi.fn().mockResolvedValue(
      '- Faturaları kes\n2. Tasarım revizyonunu gönder\n* Yedekleri doğrula'
    );

    const tasks = await extractTasksFromNoteWithAi(
      'Bugün müşteriye fatura kesilecek ve tasarım revizyonu gönderilecek.',
      ENABLED_SETTINGS,
      mockTransport
    );

    expect(tasks).toEqual([
      'Faturaları kes',
      'Tasarım revizyonunu gönder',
      'Yedekleri doğrula',
    ]);
    expect(mockTransport).toHaveBeenCalledTimes(1);
  });

  it('breaks down a complex task into actionable subtasks and summarizes week', async () => {
    const mockTransport = vi
      .fn()
      .mockResolvedValueOnce('- Kapsam dokümanını çıkar\n- Prototipi paylaş')
      .mockResolvedValueOnce('Haftalık odağınız yüksek seyretti.');

    const steps = await breakdownTaskWithAi(
      'Mobil uygulama yeniden tasarımı',
      ENABLED_SETTINGS,
      mockTransport
    );
    expect(steps).toEqual(['Kapsam dokümanını çıkar', 'Prototipi paylaş']);

    const summary = await draftWeeklySummaryWithAi(
      { completedCount: 12, plannedCount: 15, focusMinutes: 420 },
      ENABLED_SETTINGS,
      mockTransport
    );
    expect(summary).toContain('Haftalık');
  });
});
