import { describe, expect, it, beforeEach } from 'vitest';
import { buildCalendarAnswer } from './aiCalendarTools';
import { Task } from '../types/task';

const task = (id: string, title: string, date: string, status: Task['status']): Task => ({
  id, title, scheduled_date: date, status, sort_order: 0, created_at: date, updated_at: date,
  completed_at: status === 'completed' ? date : null, rollover_count: 0, reminder_at: null,
  notes: null, source_task_id: null, recurrence_rule_id: null,
});

describe('buildCalendarAnswer', () => {
  beforeEach(() => localStorage.clear());

  it('keeps completed tasks out of unfinished today results', () => {
    const answer = buildCalendarAnswer('Bugün yapılmamış hangi görevlerim var?', [
      task('done', 'Tamamlanan iş', '2026-11-30', 'completed'),
      task('open', 'Açık iş', '2026-11-30', 'open'),
    ], '2026-11-30');
    expect(answer).toContain('Açık iş');
    expect(answer).not.toContain('Tamamlanan iş');
  });

  it('answers a relative future day without mixing today tasks', () => {
    const answer = buildCalendarAnswer('Bundan 5 gün sonra hangi görevler?', [
      task('today', 'Bugünkü görev', '2026-11-30', 'open'),
      task('target', 'Hedef gündeki görev', '2026-12-05', 'open'),
    ], '2026-11-30');
    expect(answer).toContain('Hedef gündeki görev');
    expect(answer).not.toContain('Bugünkü görev');
    expect(answer).toContain('5 Aralık 2026');
  });

  it('uses the following week for “haftaya” queries', () => {
    const answer = buildCalendarAnswer('Haftaya hangi görevler var?', [
      task('current', 'Bu haftaki iş', '2026-12-02', 'open'),
      task('next', 'Gelecek haftaki iş', '2026-12-07', 'open'),
    ], '2026-12-02');
    expect(answer).toContain('Gelecek haftaki iş');
    expect(answer).not.toContain('Bu haftaki iş');
  });
});
