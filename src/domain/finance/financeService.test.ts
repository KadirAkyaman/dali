import { describe, it, expect } from 'vitest';
import {
  calculateTaxSummary,
  computeBillableHoursAmount,
  convertToBaseCurrency,
  getUpcomingExpenseRenewals,
} from './financeService';
import { DEFAULT_FINANCE_SETTINGS } from '../../types/finance';
import { Expense } from '../../types/expense';
import { FocusSession } from '../../types/focus';

describe('financeService', () => {
  it('converts multi-currency amounts accurately to base currency', () => {
    const settings = {
      ...DEFAULT_FINANCE_SETTINGS,
      base_currency: 'TRY' as const,
      rates_to_base: { TRY: 1, USD: 35, EUR: 38, GBP: 44 },
    };

    expect(convertToBaseCurrency(100, 'USD', settings)).toBe(3500);
    expect(convertToBaseCurrency(50, 'EUR', settings)).toBe(1900);
    expect(convertToBaseCurrency(1000, 'TRY', settings)).toBe(1000);
  });

  it('calculates VAT/KDV and tax reserve summary cleanly', () => {
    const summary = calculateTaxSummary({
      grossIncomeInBase: 120000,
      expensesInBase: 20000,
      vatRatePercent: 20,
      withholdingRatePercent: 15,
    });

    // KDV included or reserve calculated cleanly from net/gross
    expect(summary.netCashflow).toBe(100000);
    expect(summary.estimatedVatReserve).toBe(20000);
    expect(summary.estimatedIncomeTaxReserve).toBe(15000);
    expect(summary.takeHomeAfterTax).toBe(65000);
  });

  it('computes billable hours and amount from unbilled focus sessions for client', () => {
    const sessions: FocusSession[] = [
      {
        id: 'f1',
        task_id: null,
        project_id: null,
        client_id: 'c1',
        mode: 'focus',
        duration_minutes: 90,
        started_at: '2026-11-10T09:00:00Z',
        completed_at: '2026-11-10T10:30:00Z',
        billable: true,
        billed_month: null,
      },
      {
        id: 'f2',
        task_id: null,
        project_id: null,
        client_id: 'c1',
        mode: 'focus',
        duration_minutes: 30,
        started_at: '2026-11-11T10:00:00Z',
        completed_at: '2026-11-11T10:30:00Z',
        billable: true,
        billed_month: '2026-10', // already billed previously
      },
    ];

    const res = computeBillableHoursAmount(sessions, 'c1', 1000, '2026-11');
    expect(res.unbilledMinutes).toBe(90);
    expect(res.unbilledHours).toBe(1.5);
    expect(res.amount).toBe(1500);
    expect(res.sessionIds).toEqual(['f1']);
  });

  it('detects recurring expense renewals due within 14 days', () => {
    const expenses: Expense[] = [
      {
        id: 'e1',
        title: 'Figma Pro',
        amount: 450,
        currency: 'TRY',
        category: 'software',
        spent_at: '2026-11-01',
        created_at: '2026-11-01',
        is_recurring: true,
        recurrence_cycle: 'monthly',
        next_renewal_date: '2026-12-03',
      },
      {
        id: 'e2',
        title: 'Uzak Yenileme',
        amount: 100,
        currency: 'USD',
        category: 'software',
        spent_at: '2026-11-01',
        created_at: '2026-11-01',
        is_recurring: true,
        recurrence_cycle: 'yearly',
        next_renewal_date: '2027-05-01',
      },
    ];

    const due = getUpcomingExpenseRenewals(expenses, '2026-11-28', 14);
    expect(due).toHaveLength(1);
    expect(due[0].id).toBe('e1');
  });
});
