import { CurrencyCode } from './client';

export type IncomeCategory = 'freelance' | 'sale' | 'refund' | 'other';

export interface OneTimeIncome {
  id: string;
  title: string;
  source?: string | null;
  amount: number;
  currency: CurrencyCode;
  category: IncomeCategory;
  received_at: string;
  note?: string | null;
  created_at: string;
}

export const INCOME_CATEGORY_LABELS: Record<IncomeCategory, string> = {
  freelance: 'Tek seferlik iş',
  sale: 'Ürün / satış',
  refund: 'İade / geri ödeme',
  other: 'Diğer gelir',
};
