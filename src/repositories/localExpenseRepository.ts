import { Expense } from '../types/expense';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_expenses';

export class LocalExpenseRepository {
  getExpenses(): Expense[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed: unknown = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed as Expense[] : [];
    } catch {
      return [];
    }
  }

  saveExpenses(expenses: Expense[]): void {
    try {
      persistCollection('dali_expenses', expenses);
    } catch (error) {
      console.error('Giderler kaydedilemedi:', error);
    }
  }

  createExpense(data: Omit<Expense, 'id' | 'created_at'>): Expense {
    const expenses = this.getExpenses();
    const expense: Expense = {
      ...data,
      id: `expense-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    };
    expenses.unshift(expense);
    this.saveExpenses(expenses);
    return expense;
  }

  updateExpense(id: string, updates: Partial<Expense>): Expense {
    const expenses = this.getExpenses();
    const index = expenses.findIndex((e) => e.id === id);
    if (index === -1) throw new Error(`Expense ${id} not found`);
    const updated = { ...expenses[index], ...updates };
    expenses[index] = updated;
    this.saveExpenses(expenses);
    return updated;
  }

  recordRecurringRenewal(id: string, paidDate: string): Expense {
    const expenses = this.getExpenses();
    const template = expenses.find((e) => e.id === id);
    if (!template) throw new Error(`Expense ${id} not found`);

    const copy: Expense = {
      ...template,
      id: `expense-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      spent_at: paidDate,
      is_recurring: false,
      recurrence_cycle: null,
      next_renewal_date: null,
      created_at: new Date().toISOString(),
    };

    const anchor = new Date(`${template.next_renewal_date || paidDate}T12:00:00`);
    if (template.recurrence_cycle === 'yearly') {
      anchor.setFullYear(anchor.getFullYear() + 1);
    } else {
      anchor.setMonth(anchor.getMonth() + 1);
    }
    const nextRenewalStr = anchor.toISOString().slice(0, 10);

    const updatedList = expenses.map((e) =>
      e.id === id ? { ...e, next_renewal_date: nextRenewalStr } : e
    );
    updatedList.unshift(copy);
    this.saveExpenses(updatedList);
    return copy;
  }

  deleteExpense(id: string): boolean {
    const expenses = this.getExpenses();
    const filtered = expenses.filter((expense) => expense.id !== id);
    if (filtered.length === expenses.length) return false;
    this.saveExpenses(filtered);
    return true;
  }
}

export const localExpenseRepository = new LocalExpenseRepository();
