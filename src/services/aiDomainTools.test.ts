import { beforeEach, describe, expect, it } from 'vitest';
import { buildDailyCoachNotice, buildFinanceAnswer, buildTaskLoadAnswer, buildTaskLoadNotice, buildWorkCoachAnswer } from './aiDomainTools';
import { DEFAULT_FINANCE_SETTINGS } from '../types/finance';
import { DEFAULT_AI_SETTINGS } from '../types/settings';

describe('buildFinanceAnswer', () => {
  beforeEach(() => localStorage.clear());

  it('lists unpaid balances across every month and independent receivables', () => {
    localStorage.setItem('dali_clients', JSON.stringify([{
      id: 'client-1', name: 'Lumina Studio', status: 'active', currency: 'TRY', is_variable_fee: false,
      records: {
        '2026-04': { month: 4, year: 2026, target_amount: 10000, remaining_amount: 4000, installments: [{ id: 'pay-1', amount: 6000, paid_date: '2026-04-05' }], status: 'partial' },
        '2026-11': { month: 11, year: 2026, target_amount: 10000, remaining_amount: 10000, installments: [], status: 'pending' },
      },
    }]));
    localStorage.setItem('dali_receivables', JSON.stringify([{ description: 'Logo teslimi', amount: 2500, currency: 'TRY', due_date: '2026-11-20', status: 'pending' }]));
    const answer = buildFinanceAnswer('Bütün aylardaki alacaklarımı söyler misin?', new Date('2026-11-30T12:00:00'));
    expect(answer).toContain('Lumina Studio · Nisan 2026');
    expect(answer).toContain('Lumina Studio · Kasım 2026');
    expect(answer).toContain('Logo teslimi');
    expect(answer).toContain('16.500');
  });

  it('keeps malformed legacy periods and currencies from breaking receivable summaries', () => {
    localStorage.setItem('dali_clients', JSON.stringify([{
      id: 'legacy-client', name: 'Eski Kayıt', status: 'active', currency: 'XYZ', is_variable_fee: false,
      records: {
        '2026-99': { target_amount: 100, remaining_amount: 100, installments: [], status: 'pending' },
        '2026-10': { target_amount: 100, remaining_amount: 0, installments: [], status: 'paid' },
        '2026-11': { target_amount: 100, remaining_amount: 50, installments: [], status: 'partial' },
      },
    }]));
    const answer = buildFinanceAnswer('Bütün aylardaki alacaklarım ne kadar?', new Date('2026-11-30T12:00:00'));
    expect(answer).toContain('Eski Kayıt · Kasım 2026');
    expect(answer).toContain('₺50,00');
    expect(answer).not.toContain('Ekim 2026');
    expect(answer).not.toContain('Eylül 2027');
  });

  it('provides annual summaries and converts currencies with configured rates', () => {
    localStorage.setItem('dali_one_time_incomes', JSON.stringify([{ title: 'Danışmanlık', amount: 100, currency: 'USD', received_at: '2026-03-10', category: 'freelance' }]));
    const answer = buildFinanceAnswer('2026 yıllık gelir ve gider özeti', new Date('2026-11-30T12:00:00'), {
      ...DEFAULT_FINANCE_SETTINGS,
      base_currency: 'TRY',
      rates_to_base: { TRY: 1, USD: 35, EUR: 38, GBP: 44 },
    });
    expect(answer).toContain('2026 yıllık finans özeti');
    expect(answer).toContain('₺3.500,00');
  });

  it('answers the chat phrasing for a monthly finance report with client income and outstanding breakdowns', () => {
    localStorage.setItem('dali_clients', JSON.stringify([{
      id: 'lumina', name: 'Lumina Studio', status: 'active', currency: 'TRY', is_variable_fee: false,
      records: { '2026-11': { target_amount: 10000, remaining_amount: 4000, installments: [{ id: 'p1', amount: 6000, paid_date: '2026-11-06' }], status: 'partial' } },
    }]));
    const answer = buildFinanceAnswer('Kasım ayı finans raporumu sunar mısın nerelerden gelmiş nerelerden eksik var', new Date('2026-11-30T12:00:00'));
    expect(answer).toContain('Kasım 2026 finans özeti');
    expect(answer).toContain('Kurum detayı');
    expect(answer).toContain('Lumina Studio');
    expect(answer).toContain('4.000');
  });

  it('uses only user-selected apps for gentle focus coaching', () => {
    const settings = { ...DEFAULT_AI_SETTINGS, distraction_app_keywords: ['Steam'], distraction_warning_minutes: 45 };
    const activity = { date: '2026-11-30', total_active_seconds: 5_400, apps: [{ app_name: 'steam.exe', display_name: 'Steam', seconds: 3_600 }, { app_name: 'code.exe', display_name: 'Visual Studio Code', seconds: 1_800 }] };
    expect(buildDailyCoachNotice(activity, settings)).toContain('Steam (60 dk)');
    expect(buildWorkCoachAnswer('Bugün ne kadar boşa vakit harcadım?', '2026-11-30', [], [activity], ['activity'], settings)).toContain('Steam: **60 dk**');
    expect(buildWorkCoachAnswer('Bugün ne kadar boşa vakit harcadım?', '2026-11-30', [], [activity], ['activity'], { ...settings, distraction_app_keywords: [] })).toContain('kendiliğimden “boşa” diye sınıflandırmayacağım');
  });

  it('surfaces overdue and repeatedly deferred work without shaming language', () => {
    const settings = { ...DEFAULT_AI_SETTINGS, weekly_task_warning_threshold: 1 };
    const tasks = [
      { title: 'Eski iş', scheduled_date: '2026-11-29', status: 'open', rollover_count: 3 },
      { title: 'Yeni iş', scheduled_date: '2026-12-02', status: 'open', rollover_count: 0 },
    ];
    expect(buildTaskLoadAnswer('İş yüküm çok mu, neleri erteledim?', '2026-11-30', tasks, ['tasks'], settings)).toContain('Eski iş');
    expect(buildTaskLoadNotice('2026-11-30', tasks, settings)).toContain('beraber önceliklendirelim');
  });
});
