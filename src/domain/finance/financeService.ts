import { addDays, format, parseISO, subMonths } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Client, CurrencyCode } from '../../types/client';
import { Expense, ExpenseCategory, EXPENSE_CATEGORY_LABELS } from '../../types/expense';
import { OneTimeIncome } from '../../types/income';
import { FocusSession } from '../../types/focus';
import { DEFAULT_FINANCE_SETTINGS, FinanceSettings } from '../../types/finance';

export interface TaxReserveSummary {
  grossIncome: number;
  expenses: number;
  netCashflow: number;
  estimatedVatReserve: number;
  estimatedIncomeTaxReserve: number;
  takeHomeAfterTax: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  incomeInBase: number;
  expenseInBase: number;
  netInBase: number;
}

export interface CategorySlice {
  category: ExpenseCategory;
  label: string;
  amountInBase: number;
  sharePercent: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function convertToBaseCurrency(
  amount: number,
  currency: CurrencyCode,
  financeSettings: FinanceSettings = DEFAULT_FINANCE_SETTINGS
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === financeSettings.base_currency) return round2(amount);
  const srcRateToTry = financeSettings.rates_to_base[currency] ?? 1;
  const baseRateToTry = financeSettings.rates_to_base[financeSettings.base_currency] ?? 1;
  if (baseRateToTry <= 0) return round2(amount);
  return round2((amount * srcRateToTry) / baseRateToTry);
}

export function calculateTaxSummary(input: {
  grossIncomeInBase: number;
  expensesInBase: number;
  vatRatePercent: number;
  withholdingRatePercent: number;
}): TaxReserveSummary {
  const gross = Math.max(0, input.grossIncomeInBase);
  const exp = Math.max(0, input.expensesInBase);
  const netCashflow = round2(gross - exp);
  const vatRate = Math.max(0, input.vatRatePercent);
  const estimatedVatReserve =
    vatRate > 0 ? round2(gross - gross / (1 + vatRate / 100)) : 0;
  const estimatedIncomeTaxReserve = round2(
    Math.max(0, netCashflow) * (Math.max(0, input.withholdingRatePercent) / 100)
  );
  const takeHomeAfterTax = round2(
    netCashflow - estimatedVatReserve - estimatedIncomeTaxReserve
  );

  return {
    grossIncome: round2(gross),
    expenses: round2(exp),
    netCashflow,
    estimatedVatReserve,
    estimatedIncomeTaxReserve,
    takeHomeAfterTax,
  };
}

export function computeBillableHoursAmount(
  sessions: FocusSession[],
  clientId: string,
  hourlyRate: number,
  _yearMonth: string
): {
  unbilledMinutes: number;
  unbilledHours: number;
  amount: number;
  sessionIds: string[];
} {
  const matching = sessions.filter(
    (s) =>
      s.mode === 'focus' &&
      s.billable &&
      s.client_id === clientId &&
      !s.billed_month
  );
  const unbilledMinutes = matching.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
  const unbilledHours = round2(unbilledMinutes / 60);
  const amount = round2(unbilledHours * Math.max(0, hourlyRate));
  return {
    unbilledMinutes,
    unbilledHours,
    amount,
    sessionIds: matching.map((s) => s.id),
  };
}

export function getUpcomingExpenseRenewals(
  expenses: Expense[],
  todayStr: string,
  windowDays: number = 14
): Expense[] {
  const limitDateStr = format(addDays(parseISO(todayStr), windowDays), 'yyyy-MM-dd');
  return expenses
    .filter(
      (e) =>
        Boolean(e.is_recurring) &&
        Boolean(e.next_renewal_date) &&
        (e.next_renewal_date as string) <= limitDateStr
    )
    .sort((a, b) => (a.next_renewal_date || '').localeCompare(b.next_renewal_date || ''));
}

export function build12MonthCashflowSeries(
  clients: Client[],
  expenses: Expense[],
  incomes: OneTimeIncome[],
  financeSettings: FinanceSettings,
  referenceDate: Date = new Date()
): MonthlyCashflowPoint[] {
  const points: MonthlyCashflowPoint[] = [];

  for (let i = 11; i >= 0; i -= 1) {
    const dt = subMonths(referenceDate, i);
    const monthKey = format(dt, 'yyyy-MM');
    const label = format(dt, 'MMM yy', { locale: tr });

    let incomeInBase = 0;
    let expenseInBase = 0;

    for (const c of clients) {
      const rec = c.records[monthKey];
      if (!rec) continue;
      const paid = rec.installments.reduce((sum, inst) => sum + inst.amount, 0);
      incomeInBase += convertToBaseCurrency(paid, c.currency, financeSettings);
    }

    for (const inc of incomes) {
      if (inc.received_at.slice(0, 7) === monthKey) {
        incomeInBase += convertToBaseCurrency(inc.amount, inc.currency, financeSettings);
      }
    }

    for (const exp of expenses) {
      if (exp.spent_at.slice(0, 7) === monthKey) {
        expenseInBase += convertToBaseCurrency(exp.amount, exp.currency, financeSettings);
      }
    }

    incomeInBase = round2(incomeInBase);
    expenseInBase = round2(expenseInBase);

    points.push({
      monthKey,
      label,
      incomeInBase,
      expenseInBase,
      netInBase: round2(incomeInBase - expenseInBase),
    });
  }

  return points;
}

export function buildExpenseCategoryBreakdown(
  expenses: Expense[],
  financeSettings: FinanceSettings
): CategorySlice[] {
  const totals: Partial<Record<ExpenseCategory, number>> = {};
  let grandTotal = 0;

  for (const exp of expenses) {
    const converted = convertToBaseCurrency(exp.amount, exp.currency, financeSettings);
    totals[exp.category] = (totals[exp.category] || 0) + converted;
    grandTotal += converted;
  }

  return (Object.entries(totals) as [ExpenseCategory, number][])
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([category, amountInBase]) => ({
      category,
      label: EXPENSE_CATEGORY_LABELS[category],
      amountInBase: round2(amountInBase),
      sharePercent: grandTotal > 0 ? Math.round((amountInBase / grandTotal) * 100) : 0,
    }));
}
