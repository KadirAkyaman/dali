import { describe, it, expect, vi } from 'vitest';
import {
  extractTasksFromNoteWithAi,
  breakdownTaskWithAi,
  draftWeeklySummaryWithAi,
  extractTaskProposalWithAi,
  extractFinanceProposalWithAi,
  extractRescheduleProposalWithAi,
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

  it('validates task proposal dates and only accepts listed project IDs', async () => {
    const originalFetch = globalThis.fetch;
    const response = (content: string) => ({ ok: true, json: async () => ({ message: { content } }) }) as Response;
    globalThis.fetch = vi.fn().mockResolvedValueOnce(response('{"action":"create_task","title":"SEO raporunu hazırla","scheduled_date":"2026-12-02","project_id":"p1","recurrence_frequency":"weekly","recurrence_interval":1,"recurrence_weekdays":[1]}'))
      .mockResolvedValueOnce(response('{"action":"create_task","title":"SEO raporunu hazırla","scheduled_date":"2026-02-30","project_id":"p1"}'))
      .mockResolvedValueOnce(response('{"action":"create_task","title":"SEO raporunu hazırla","scheduled_date":"2026-12-02","project_id":"unlisted"}'));
    try {
      const projects = [{ id: 'p1', name: 'SEO' }];
      const valid = await extractTaskProposalWithAi('SEO raporu oluştur', '2026-12-01', projects, ENABLED_SETTINGS);
      expect(valid?.project_id).toBe('p1');
      expect(valid?.recurrence_frequency).toBe('weekly');
      expect(valid?.recurrence_weekdays).toEqual([1]);
      expect(await extractTaskProposalWithAi('SEO raporu oluştur', '2026-12-01', projects, ENABLED_SETTINGS)).toBeNull();
      const unlisted = await extractTaskProposalWithAi('SEO raporu oluştur', '2026-12-01', projects, ENABLED_SETTINGS);
      expect(unlisted?.project_id).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('rejects ambiguous and completed task reschedule targets', async () => {
    const originalFetch = globalThis.fetch;
    const response = (content: string) => ({ ok: true, json: async () => ({ message: { content } }) }) as Response;
    globalThis.fetch = vi.fn().mockResolvedValueOnce(response('{"action":"reschedule_task","task_id":"done","scheduled_date":"2026-12-04"}'))
      .mockResolvedValueOnce(response('{"action":"reschedule_task","task_id":"missing","scheduled_date":"2026-12-04"}'))
      .mockResolvedValueOnce(response('{"action":"reschedule_task","task_id":"open","scheduled_date":"2026-11-29"}'));
    try {
      const tasks = [
        { id: 'done', title: 'Tamamlandı', scheduled_date: '2026-11-28', status: 'completed' },
        { id: 'open', title: 'Açık görev', scheduled_date: null, status: 'pending' },
      ];
      expect(await extractRescheduleProposalWithAi('görevi taşı', '2026-11-30', tasks, ENABLED_SETTINGS)).toBeNull();
      expect(await extractRescheduleProposalWithAi('görevi taşı', '2026-11-30', tasks, ENABLED_SETTINGS)).toBeNull();
      expect(await extractRescheduleProposalWithAi('görevi taşı', '2026-11-30', tasks, ENABLED_SETTINGS)).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('validates finance proposals and only accepts a listed client for an installment', async () => {
    const originalFetch = globalThis.fetch;
    const response = (content: string) => ({ ok: true, json: async () => ({ message: { content } }) }) as Response;
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(response('{"action":"create_finance_record","kind":"client_payment","title":"Lumina Studio tahsilatı","amount":5000,"currency":"TRY","date":"2026-11-30","period":"2026-11","client_id":"c1","note":"İlk taksit"}'))
      .mockResolvedValueOnce(response('{"action":"create_finance_record","kind":"client_payment","title":"Başka kurum tahsilatı","amount":5000,"currency":"TRY","date":"2026-11-30","period":"2026-11","client_id":"unlisted"}'))
      .mockResolvedValueOnce(response('{"action":"create_finance_record","kind":"income","title":"Geçersiz tarih","amount":100,"currency":"TRY","date":"2026-02-30","category":"freelance"}'));
    try {
      const clients = [{ id: 'c1', name: 'Lumina Studio' }];
      const valid = await extractFinanceProposalWithAi('Lumina 5 bin gönderdi, kasım tahsilatı ekle', '2026-11-30', ENABLED_SETTINGS, [], clients);
      expect(valid).toMatchObject({ kind: 'client_payment', client_id: 'c1', period: '2026-11', amount: 5000 });
      expect(await extractFinanceProposalWithAi('kurum ödemesi ekle', '2026-11-30', ENABLED_SETTINGS, [], clients)).toBeNull();
      expect(await extractFinanceProposalWithAi('gelir ekle', '2026-11-30', ENABLED_SETTINGS, [], clients)).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
