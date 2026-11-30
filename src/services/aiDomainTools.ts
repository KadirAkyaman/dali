import { Client, CurrencyCode } from '../types/client';
import { Expense } from '../types/expense';
import { OneTimeIncome } from '../types/income';

const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const CURRENCIES: CurrencyCode[] = ['TRY', 'USD', 'EUR', 'GBP'];

function readArray<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value as T[] : [];
  } catch { return []; }
}

function targetPeriod(query: string, referenceDate: Date): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  const monthIndex = MONTHS.findIndex((month) => normalized.includes(month));
  const yearMatch = normalized.match(/\b(20\d{2})\b/);
  if (monthIndex >= 0) return `${yearMatch?.[1] || referenceDate.getFullYear()}-${String(monthIndex + 1).padStart(2, '0')}`;
  if (/\b(geçen ay|önceki ay)\b/.test(normalized)) {
    const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
  if (/\b(gelecek ay|önümüzdeki ay)\b/.test(normalized)) {
    const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
  if (/\b(bu ay|şu an|şimdi|aylık|ayda)\b/.test(normalized)) {
    return `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}`;
  }
  return null;
}

function monthLabel(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return `${MONTHS[month - 1][0].toLocaleUpperCase('tr-TR')}${MONTHS[month - 1].slice(1)} ${year}`;
}

function money(value: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
}

export function buildFinanceAnswer(query: string, referenceDate = new Date()): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  if (!/(gelir|kazan|tahsilat|kurum|müşteri|gider|harcama|finans|bakiye)/i.test(normalized)) return null;
  if (/\b(ekle|oluştur|kaydet|düzenle|sil|not et|işle)\b/i.test(normalized)) return null;
  const period = targetPeriod(query, referenceDate);
  if (!period && !/(ne kadar|kaç|özet|toplam|bakiye|rapor|durumum|durumu\??)/i.test(normalized)) return null;
  if (!period) return 'Finans kayıtlarını doğru dönem için hesaplayabilmem adına hangi ayı kastettiğini söyler misin? Örneğin “Kasım 2026 gelir ve giderim”.';

  const clients = readArray<Client>('dali_clients');
  const incomes = readArray<OneTimeIncome>('dali_one_time_incomes');
  const expenses = readArray<Expense>('dali_expenses');
  const totals = new Map<CurrencyCode, {
    client: number;
    extra: number;
    expense: number;
    outstanding: number;
    unknown: number;
    clients: Array<{ name: string; paid: number; outstanding: number; amountUnknown: boolean }>;
  }>();
  const get = (currency: CurrencyCode) => {
    if (!totals.has(currency)) totals.set(currency, { client: 0, extra: 0, expense: 0, outstanding: 0, unknown: 0, clients: [] });
    return totals.get(currency)!;
  };

  for (const client of clients) {
    if (client.status === 'archived') continue;
    const record = client.records?.[period];
    if (!record) continue;
    const target = Number(record.target_amount) || 0;
    const paid = (Array.isArray(record.installments) ? record.installments : [])
      .filter((payment) => payment.paid_date?.startsWith(period))
      .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const outstanding = Math.max(0, Number(record.remaining_amount ?? target - paid) || 0);
    const amountUnknown = Boolean(client.is_variable_fee && !target && paid === 0 && ['pending', 'overdue'].includes(record.status));
    const totalsForCurrency = get(client.currency);
    totalsForCurrency.client += paid;
    totalsForCurrency.outstanding += outstanding;
    if (amountUnknown) totalsForCurrency.unknown += 1;
    if (paid > 0 || outstanding > 0 || amountUnknown) {
      totalsForCurrency.clients.push({ name: client.name, paid, outstanding, amountUnknown });
    }
  }

  for (const income of incomes) {
    if (income.received_at?.startsWith(period)) get(income.currency).extra += Number(income.amount) || 0;
  }
  for (const expense of expenses) {
    if (expense.spent_at?.startsWith(period)) get(expense.currency).expense += Number(expense.amount) || 0;
  }

  const rows = CURRENCIES.flatMap((currency) => {
    const value = totals.get(currency);
    if (!value || Object.values(value).every((number) => number === 0)) return [];
    const gross = value.client + value.extra;
    const wantsClientBreakdown = /(?:hangi kurum|hangi müşteri|kimden|kurum bazında|müşteri bazında|kurum detay|müşteri detay)/i.test(normalized);
    return [
      `**${currency}**`,
      `- Kurum tahsilatı: ${money(value.client, currency)}`,
      `- Tek seferlik gelir: ${money(value.extra, currency)}`,
      `- Toplam gerçekleşen gelir: ${money(gross, currency)}`,
      `- Gider: ${money(value.expense, currency)}`,
      `- Gelir eksi gider: ${money(gross - value.expense, currency)}`,
      ...(value.outstanding > 0 ? [`- Kurumlarda kayıtlı kalan tutar: ${money(value.outstanding, currency)}`] : []),
      ...(value.unknown > 0 ? [`- Ücreti henüz belli olmayan kurum: ${value.unknown}`] : []),
      ...(wantsClientBreakdown && value.clients.length > 0
        ? ['', '**Kurum detayı**', ...value.clients.map((client) => {
            const received = `alınan ${money(client.paid, currency)}`;
            if (client.amountUnknown) return `- ${client.name}: ${received}; bu dönem ücreti henüz netleşmemiş.`;
            if (client.outstanding > 0) return `- ${client.name}: ${received}; kalan ${money(client.outstanding, currency)}.`;
            return `- ${client.name}: alınan ${money(client.paid, currency)}; kayıtlı kalan tutar yok.`;
          })]
        : []),
    ];
  });

  return `**${monthLabel(period)} finans özeti**\n\n${rows.length ? rows.join('\n') : 'Bu dönem için eşleşen tahsilat, ek gelir veya gider kaydı bulamadım.'}\n\n*Tutarlar Dali’de kayıtlı ödeme ve işlem tarihlerine göre, para birimleri ayrı ayrı hesaplandı. Kur dönüşümü yapılmadı.*`;
}
