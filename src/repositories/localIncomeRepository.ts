import { OneTimeIncome } from '../types/income';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_one_time_incomes';

export class LocalIncomeRepository {
  getIncomes(): OneTimeIncome[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed: unknown = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed as OneTimeIncome[] : [];
    } catch {
      return [];
    }
  }

  saveIncomes(incomes: OneTimeIncome[]): void {
    try {
      persistCollection('dali_one_time_incomes', incomes);
    } catch (error) {
      console.error('Ek gelirler kaydedilemedi:', error);
    }
  }

  createIncome(data: Omit<OneTimeIncome, 'id' | 'created_at'>): OneTimeIncome {
    const incomes = this.getIncomes();
    const income: OneTimeIncome = {
      ...data,
      id: `income-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    };
    incomes.unshift(income);
    this.saveIncomes(incomes);
    return income;
  }

  deleteIncome(id: string): boolean {
    const incomes = this.getIncomes();
    const filtered = incomes.filter((income) => income.id !== id);
    if (filtered.length === incomes.length) return false;
    this.saveIncomes(filtered);
    return true;
  }
}

export const localIncomeRepository = new LocalIncomeRepository();
