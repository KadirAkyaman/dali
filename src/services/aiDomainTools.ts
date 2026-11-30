import { addDays, format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Client, CurrencyCode } from '../types/client';
import { Expense } from '../types/expense';
import { OneTimeIncome } from '../types/income';
import { FinanceSettings } from '../types/finance';
import { convertToBaseCurrency } from '../domain/finance/financeService';
import { FocusSession } from '../types/focus';
import { AiAssistantSettings } from '../types/settings';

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

function targetPeriods(query: string, referenceDate: Date): string[] | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  const explicitYear = normalized.match(/\b(20\d{2})\b/);
  const yearIntent = /(?:yıllık|yıl boyunca|bu yıl|geçen yıl|önceki yıl|yılın tamamı|yıl toplamı)/i.test(normalized);
  if (yearIntent && (explicitYear || /(?:bu yıl|geçen yıl|önceki yıl)/i.test(normalized))) {
    const year = explicitYear ? Number(explicitYear[1]) : referenceDate.getFullYear() - (/geçen yıl|önceki yıl/i.test(normalized) ? 1 : 0);
    return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
  }
  const period = targetPeriod(query, referenceDate);
  return period ? [period] : null;
}

function monthLabel(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return `${MONTHS[month - 1][0].toLocaleUpperCase('tr-TR')}${MONTHS[month - 1].slice(1)} ${year}`;
}

function money(value: number, currency: CurrencyCode): string {
  const safeCurrency: CurrencyCode = CURRENCIES.includes(currency) ? currency : 'TRY';
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: safeCurrency, maximumFractionDigits: 2 }).format(value);
}

function safeCurrency(currency: unknown): CurrencyCode {
  return CURRENCIES.includes(currency as CurrencyCode) ? currency as CurrencyCode : 'TRY';
}

export interface ActivitySummaryForCoach {
  date: string;
  total_active_seconds: number;
  apps: Array<{ app_name?: string; display_name?: string; seconds?: number }>;
}

export function buildWorkCoachAnswer(query: string, todayStr: string, focusSessions: FocusSession[], activityDays: ActivitySummaryForCoach[], scopes: readonly string[], settings: AiAssistantSettings): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  const focusIntent = /(?:odak|odakland|çalışma süresi|calisma suresi|pomodoro|verimlilik)/i.test(normalized);
  const activityIntent = /(?:uygulama süresi|ekran başında|ekran basinda|dikkat dağıt|dikkat dagit|boşa|bosa|hangi uygulama|süre günlüğü|sure gunlugu)/i.test(normalized);
  if (!focusIntent && !activityIntent) return null;
  if (focusIntent && !scopes.includes('focus')) return 'Odak oturumlarını değerlendirebilmem için asistan ayarlarında **Odak oturumları** kaynağını aç.';
  if (activityIntent && !scopes.includes('activity')) return 'Uygulama kullanım sürelerini değerlendirebilmem için asistan ayarlarında **Uygulama süre günlüğü** kaynağını aç.';
  const end = parseISO(todayStr);
  const start = addDays(end, -6);
  const startStr = format(start, 'yyyy-MM-dd');
  const focus = scopes.includes('focus') ? focusSessions.filter((session) => session.mode === 'focus' && session.completed_at.slice(0, 10) >= startStr && session.completed_at.slice(0, 10) <= todayStr) : [];
  const days = scopes.includes('activity') ? activityDays.filter((day) => day.date >= startStr && day.date <= todayStr) : [];
  const lines = [`**Çalışma günlüğü · ${format(start, 'd MMM', { locale: tr })} – ${format(end, 'd MMM yyyy', { locale: tr })}**`];
  if (focusIntent) {
    const focusMinutes = focus.reduce((sum, session) => sum + Math.max(0, Number(session.duration_minutes) || 0), 0);
    const daysWithFocus = new Set(focus.map((session) => session.completed_at.slice(0, 10))).size;
    const average = daysWithFocus ? Math.round(focusMinutes / daysWithFocus) : 0;
    lines.push('', `- Odak oturumu: **${focus.length}**`, `- Toplam odak süresi: **${Math.floor(focusMinutes / 60)} sa ${focusMinutes % 60} dk**`, `- Odak kaydı olan gün: **${daysWithFocus}** · günlük ortalama **${average} dk**`);
    const goal = Math.max(0, Math.min(1440, Number(settings.daily_focus_goal_minutes) || 0));
    if (goal > 0 && focus.length > 0 && focusMinutes < goal * 7) lines.push(`- Kendi belirlediğin haftalık odak hedefine **${Math.floor((goal * 7 - focusMinutes) / 60)} sa ${((goal * 7 - focusMinutes) % 60)} dk** kaldı. Bunu bir baskı değil, planlama işareti olarak düşün.`);
    if (focus.length) {
      const byDay = new Map<string, number>();
      for (const session of focus) {
        const label = format(parseISO(session.completed_at.slice(0, 10)), 'EEEE', { locale: tr });
        byDay.set(label, (byDay.get(label) || 0) + session.duration_minutes);
      }
      const best = [...byDay].sort((a, b) => b[1] - a[1])[0];
      lines.push(`- En uzun toplam odak günü: **${best[0]} · ${best[1]} dk**`);
    } else lines.push('- Bu aralıkta tamamlanmış odak kaydı bulamadım.');
  }
  if (activityIntent) {
    const apps = days.flatMap((day) => day.apps.map((app) => ({ name: app.display_name || app.app_name || 'Bilinmeyen uygulama', seconds: Math.max(0, Number(app.seconds) || 0) })));
    const totals = new Map<string, number>();
    for (const app of apps) totals.set(app.name, (totals.get(app.name) || 0) + app.seconds);
    const distractionKeywords = settings.distraction_app_keywords ?? [];
    const wantsDistractionOnly = /(?:boşa|bosa|dikkat dağıt|dikkat dagit|gereksiz)/i.test(normalized);
    const selectedApps = [...totals].sort((a, b) => b[1] - a[1]).filter(([name]) => !wantsDistractionOnly || distractionKeywords.some((keyword) => keyword.trim().length > 1 && name.toLocaleLowerCase('tr-TR').includes(keyword.toLocaleLowerCase('tr-TR'))));
    lines.push('', `- Toplam aktif bilgisayar kullanımı: **${Math.floor(days.reduce((sum, day) => sum + (Number(day.total_active_seconds) || 0), 0) / 3600)} sa ${Math.floor(days.reduce((sum, day) => sum + (Number(day.total_active_seconds) || 0), 0) % 3600 / 60)} dk**`);
    if (wantsDistractionOnly && !distractionKeywords.length) lines.push('', 'Hangi uygulamaları dikkat dağıtıcı sayacağını henüz seçmedin. Asistan ayarlarında **Dikkat dağıtan uygulama adları** alanına örneğin oyun veya sosyal medya uygulamalarını yazabilirsin. Kullandığın tüm süreyi kendiliğimden “boşa” diye sınıflandırmayacağım.');
    else if (selectedApps.length) lines.push('', `**${wantsDistractionOnly ? 'Senin belirlediğin uygulamalar' : 'En çok kullanılan uygulamalar'}**`, ...selectedApps.slice(0, 8).map(([name, seconds]) => `- ${name}: **${Math.floor(seconds / 60)} dk**`));
    else lines.push('', 'Bu aralıkta eşleşen uygulama kullanım kaydı bulamadım.');
  }
  lines.push('', '*Bu değerlendirme yalnızca Dali’de kayıtlı odak oturumları ve uygulama sürelerine dayanır; kişisel indeks dışına veri gönderilmez.*');
  return lines.join('\n');
}

export function buildDailyCoachNotice(summary: ActivitySummaryForCoach, settings: AiAssistantSettings): string | null {
  if (!settings.work_coach_enabled) return null;
  const keywords = settings.distraction_app_keywords ?? [];
  const threshold = Math.max(1, Number(settings.distraction_warning_minutes) || 45);
  const matches = summary.apps.map((app) => ({ name: app.display_name || app.app_name || 'Uygulama', minutes: Math.floor((Number(app.seconds) || 0) / 60) }))
    .filter((app) => app.minutes >= threshold && keywords.some((keyword) => keyword.trim().length > 1 && app.name.toLocaleLowerCase('tr-TR').includes(keyword.toLocaleLowerCase('tr-TR'))))
    .sort((a, b) => b.minutes - a.minutes);
  if (!matches.length) return null;
  const top = matches.slice(0, 2).map((app) => `${app.name} (${app.minutes} dk)`).join(', ');
  return `Bugün seçtiğin dikkat dağıtan uygulamalarda ${top} görünüyor. Bu bir yargı değil; istersen şimdi kısa bir odak bloğu başlatalım.`;
}

export function buildTaskLoadAnswer(query: string, todayStr: string, tasks: Array<{ title: string; scheduled_date: string | null; status: string; rollover_count: number; priority?: string | null }>, scopes: readonly string[], settings: AiAssistantSettings): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  if (!/(?:ertele|gecik|yetiş|yuk|yük|iş yük|biriken|çok görev|aşırı|asiri)/i.test(normalized)) return null;
  if (!scopes.includes('tasks')) return 'Görev yükünü değerlendirebilmem için asistan ayarlarında **Görevler ve günlük akış** kaynağını aç.';
  const nextWeekEnd = format(addDays(parseISO(todayStr), 6), 'yyyy-MM-dd');
  const open = tasks.filter((task) => task.status !== 'completed');
  const overdue = open.filter((task) => task.scheduled_date && task.scheduled_date < todayStr);
  const upcoming = open.filter((task) => task.scheduled_date && task.scheduled_date >= todayStr && task.scheduled_date <= nextWeekEnd);
  const repeatedlyDeferred = open.filter((task) => Number(task.rollover_count) >= 2).sort((a, b) => b.rollover_count - a.rollover_count);
  const threshold = Math.max(1, Math.min(100, Number(settings.weekly_task_warning_threshold) || 20));
  const overloaded = upcoming.length > threshold;
  return [
    `**Görev yükü · ${todayStr} – ${nextWeekEnd}**`,
    '',
    `- Önümüzdeki 7 gündeki açık görev: **${upcoming.length}** (uyarı eşiğin: ${threshold})`,
    `- Tarihi geçmiş açık görev: **${overdue.length}**`,
    `- En az 2 kez ertelenmiş açık görev: **${repeatedlyDeferred.length}**`,
    ...(overdue.length ? ['', '**Öncelikli gözden geçirme**', ...overdue.slice(0, 8).map((task) => `- ${task.title} · ${task.scheduled_date}`)] : []),
    ...(repeatedlyDeferred.length ? ['', '**Tekrar takılan işler**', ...repeatedlyDeferred.slice(0, 5).map((task) => `- ${task.title} · ${task.rollover_count} kez ertelendi`)] : []),
    '',
    overloaded ? 'Bu hafta belirlediğin görev eşiğinin üzerinde görünüyor. Birkaç işi başka güne almak veya bir işi alt adımlara bölmek yükü daha yönetilebilir yapabilir.' : 'Kayıtlı görev sayısı belirlediğin haftalık eşiğin altında. Bu değerlendirme yalnızca Dali’deki açık görevlere dayanıyor.',
  ].join('\n');
}

export function buildTaskLoadNotice(todayStr: string, tasks: Array<{ title: string; scheduled_date: string | null; status: string; rollover_count: number }>, settings: AiAssistantSettings): string | null {
  if (settings.work_coach_enabled === false) return null;
  const end = format(addDays(parseISO(todayStr), 6), 'yyyy-MM-dd');
  const open = tasks.filter((task) => task.status !== 'completed');
  const overdue = open.filter((task) => task.scheduled_date && task.scheduled_date < todayStr).length;
  const upcoming = open.filter((task) => task.scheduled_date && task.scheduled_date >= todayStr && task.scheduled_date <= end).length;
  const threshold = Math.max(1, Math.min(100, Number(settings.weekly_task_warning_threshold) || 20));
  const stalled = open.filter((task) => Number(task.rollover_count) >= 2).length;
  if (upcoming <= threshold && overdue === 0 && stalled < 3) return null;
  return `Bu hafta Dali’de ${upcoming} açık görev var${overdue ? `, ${overdue} tanesinin tarihi geçmiş` : ''}${stalled ? `; ${stalled} iş en az iki kez ertelenmiş` : ''}. İstersen beraber önceliklendirelim.`;
}

export function buildFinanceAnswer(query: string, referenceDate = new Date(), financeSettings?: FinanceSettings): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  if (!/(gelir|kazan|tahsilat|kurum|müşteri|gider|harcama|finans|bakiye|alacak|ödenmemiş|ödenmemis)/i.test(normalized)) return null;
  if (/\b(ekle|oluştur|kaydet|düzenle|sil|not et|işle)\b/i.test(normalized)) return null;
  if (/(?:alacak|ödenmemiş|ödenmemis|tahsil edilmemiş|tahsil edilmemis).{0,35}(?:hepsi|tüm(?:ü|ünü)?|bütün|butun|hangi|kim|ne kadar|var mı|var mi|aylar)|(?:hepsi|tüm(?:ü|ünü)?|bütün|butun|aylar).{0,25}(?:alacak|ödenmemiş|ödenmemis)/i.test(normalized)) {
    const currentPeriod = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}`;
    const clients = readArray<Client>('dali_clients').filter((client) => client.status !== 'archived');
    const rows: string[] = [];
    const totals = new Map<CurrencyCode, number>();
    for (const client of clients) {
      for (const [period, record] of Object.entries(client.records || {}).sort(([a], [b]) => a.localeCompare(b))) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || String(record.status) === 'paid') continue;
        const target = Number(record.target_amount) || 0;
        const paid = (Array.isArray(record.installments) ? record.installments : []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const remaining = Math.max(0, Number(record.remaining_amount ?? target - paid) || 0);
        const amountUnknown = Boolean(client.is_variable_fee && target <= 0 && ['pending', 'overdue'].includes(record.status));
        if (remaining <= 0 && !amountUnknown) continue;
        const overdue = record.status === 'overdue' || (record.status !== 'paid' && period < currentPeriod);
        const label = monthLabel(period);
        const currency = safeCurrency(client.currency);
        rows.push(`- **${client.name} · ${label}:** ${amountUnknown ? 'tutar henüz belli değil' : `${money(remaining, currency)}${paid > 0 ? ` kaldı (şimdiye kadar ${money(paid, currency)} alındı)` : ''}`} · ${overdue ? 'gecikmiş' : 'bekliyor'}`);
        if (remaining > 0) totals.set(currency, (totals.get(currency) || 0) + remaining);
      }
    }
    for (const item of readArray<{ description: string; amount: number; currency: CurrencyCode; due_date: string; status: string }>('dali_receivables')) {
      if (item.status !== 'pending') continue;
      const overdue = item.due_date <= `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;
      const currency = safeCurrency(item.currency);
      rows.push(`- **${item.description}:** ${money(Number(item.amount) || 0, currency)} · vade ${item.due_date} · ${overdue ? 'gecikmiş' : 'bekliyor'}`);
      totals.set(currency, (totals.get(currency) || 0) + (Number(item.amount) || 0));
    }
    const totalLines = CURRENCIES.flatMap((currency) => totals.has(currency) ? [`- ${currency}: **${money(totals.get(currency)!, currency)}**`] : []);
    return `**Açık alacakların · tüm kayıtlı dönemler**\n\n${rows.length ? `${rows.join('\n')}\n\n**Para birimine göre toplam**\n${totalLines.join('\n')}` : 'Kayıtlı açık alacak bulunmuyor.'}\n\n*Tutarlar Dali’de kayıtlı bekleyen kurum ödemeleri ve alacaklardan hesaplandı; para birimleri ayrı tutuldu.*`;
  }
  const periods = targetPeriods(query, referenceDate);
  if (!periods && !/(ne kadar|kaç|özet|toplam|bakiye|rapor|durumum|durumu\??)/i.test(normalized)) return null;
  if (!periods) return 'Finans kayıtlarını doğru dönem için hesaplayabilmem adına hangi ayı veya yılı kastettiğini söyler misin? Örneğin “Kasım 2026 gelir ve giderim” ya da “2026 yıllık finans özeti”.';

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
    for (const period of periods) {
      const record = client.records?.[period];
      if (!record) continue;
      const target = Number(record.target_amount) || 0;
      const paid = (Array.isArray(record.installments) ? record.installments : [])
        .filter((payment) => payment.paid_date?.startsWith(period))
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      const outstanding = Math.max(0, Number(record.remaining_amount ?? target - paid) || 0);
      const amountUnknown = Boolean(client.is_variable_fee && !target && paid === 0 && ['pending', 'overdue'].includes(record.status));
      const totalsForCurrency = get(safeCurrency(client.currency));
      totalsForCurrency.client += paid;
      totalsForCurrency.outstanding += outstanding;
      if (amountUnknown) totalsForCurrency.unknown += 1;
      if (paid > 0 || outstanding > 0 || amountUnknown) {
        totalsForCurrency.clients.push({ name: `${client.name} · ${monthLabel(period)}`, paid, outstanding, amountUnknown });
      }
    }
  }

  for (const income of incomes) {
    if (periods.some((period) => income.received_at?.startsWith(period))) get(safeCurrency(income.currency)).extra += Number(income.amount) || 0;
  }
  for (const expense of expenses) {
    if (periods.some((period) => expense.spent_at?.startsWith(period))) get(safeCurrency(expense.currency)).expense += Number(expense.amount) || 0;
  }
  for (const receivable of readArray<{ amount: number; currency: CurrencyCode; due_date: string; status: string }>('dali_receivables')) {
    if (receivable.status === 'pending' && periods.some((period) => receivable.due_date?.startsWith(period))) {
      get(safeCurrency(receivable.currency)).outstanding += Number(receivable.amount) || 0;
    }
  }

  let baseIncome = 0;
  let baseExpense = 0;
  let baseOutstanding = 0;
  const safeFinanceSettings = financeSettings ? {
    ...financeSettings,
    base_currency: safeCurrency(financeSettings.base_currency),
    rates_to_base: Object.fromEntries(CURRENCIES.map((currency) => [currency, Math.max(0.000001, Number(financeSettings.rates_to_base?.[currency]) || 1)])) as FinanceSettings['rates_to_base'],
  } : undefined;
  const rows = CURRENCIES.flatMap((currency) => {
    const value = totals.get(currency);
    if (!value || Object.values(value).every((number) => number === 0)) return [];
    const gross = value.client + value.extra;
    baseIncome += convertToBaseCurrency(gross, currency, safeFinanceSettings);
    baseExpense += convertToBaseCurrency(value.expense, currency, safeFinanceSettings);
    baseOutstanding += convertToBaseCurrency(value.outstanding, currency, safeFinanceSettings);
    const wantsClientBreakdown = /(?:hangi kurum|hangi müşteri|kimden|nereden gel|nerelerden gel|hangi gelir kaynağı|gelir kaynağı|kurum bazında|müşteri bazında|kurum detay|müşteri detay)/i.test(normalized);
    return [
      `**${currency}**`,
      `- Kurum tahsilatı: ${money(value.client, currency)}`,
      `- Tek seferlik gelir: ${money(value.extra, currency)}`,
      `- Toplam gerçekleşen gelir: ${money(gross, currency)}`,
      `- Gider: ${money(value.expense, currency)}`,
      `- Gelir eksi gider: ${money(gross - value.expense, currency)}`,
      ...(value.outstanding > 0 ? [`- Kayıtlı açık alacak: ${money(value.outstanding, currency)}`] : []),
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

  const periodLabel = periods.length === 12 ? `${periods[0].slice(0, 4)} yıllık` : monthLabel(periods[0]);
  const baseCurrency = safeCurrency(financeSettings?.base_currency || 'TRY');
  const baseLine = `\n\n**Kur ayarına göre ${baseCurrency} karşılığı**\n- Gerçekleşen gelir: ${money(baseIncome, baseCurrency)}\n- Gider: ${money(baseExpense, baseCurrency)}\n- Net nakit akışı: ${money(baseIncome - baseExpense, baseCurrency)}${baseOutstanding > 0 ? `\n- Açık alacak: ${money(baseOutstanding, baseCurrency)}` : ''}`;
  return `**${periodLabel} finans özeti**\n\n${rows.length ? rows.join('\n') : 'Bu dönem için eşleşen tahsilat, ek gelir veya gider kaydı bulamadım.'}${rows.length ? baseLine : ''}\n\n*Tutarlar işlem tarihine göre gruplandı; dönüştürülmüş toplam için Dali finans kur ayarları kullanıldı.*`;
}
