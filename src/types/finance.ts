import { CurrencyCode } from './client';

export interface FinanceSettings {
  base_currency: CurrencyCode;
  rates_to_base: Record<CurrencyCode, number>;
  default_vat_rate: number; // e.g. 20 (%)
  default_withholding_rate: number; // e.g. 15 (%)
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  base_currency: 'TRY',
  rates_to_base: {
    TRY: 1,
    USD: 35,
    EUR: 38,
    GBP: 44,
  },
  default_vat_rate: 20,
  default_withholding_rate: 15,
};
