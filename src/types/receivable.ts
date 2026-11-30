import { CurrencyCode } from './client';

export interface Receivable {
  id: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  due_date: string; // YYYY-MM-DD
  status: 'pending' | 'received';
  received_date: string | null; // YYYY-MM-DD
  received_month: string | null; // YYYY-MM
  created_at: string;
  updated_at: string;
}

export interface CreateReceivableDTO {
  description: string;
  amount: number;
  currency: CurrencyCode;
  due_date: string;
}
