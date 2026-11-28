import { CurrencyCode } from './client';

export type ExpenseCategory = 'software' | 'advertising' | 'operations' | 'equipment' | 'other';

export interface Expense {
  id: string;
  title: string;
  vendor?: string | null;
  amount: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  spent_at: string;
  note?: string | null;
  created_at: string;
  is_recurring?: boolean;
  recurrence_cycle?: 'monthly' | 'yearly' | null;
  next_renewal_date?: string | null;
  vat_rate?: number | null;
  client_id?: string | null;
  project_id?: string | null;
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  software: 'Yazılım & sistemler',
  advertising: 'Reklam & pazarlama',
  operations: 'Operasyon',
  equipment: 'Ekipman',
  other: 'Diğer',
};
