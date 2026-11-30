import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  FileCheck2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Client,
  CURRENCY_SYMBOLS,
  CurrencyCode,
  MONTH_NAMES_TR,
  PaymentInstallment,
} from '../../types/client';
import { Expense, EXPENSE_CATEGORY_LABELS } from '../../types/expense';
import { INCOME_CATEGORY_LABELS, OneTimeIncome } from '../../types/income';
import { DEFAULT_FINANCE_SETTINGS, FinanceSettings } from '../../types/finance';
import { FocusSession } from '../../types/focus';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localExpenseRepository } from '../../repositories/localExpenseRepository';
import { localIncomeRepository } from '../../repositories/localIncomeRepository';
import { localReceivableRepository } from '../../repositories/localReceivableRepository';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { Receivable } from '../../types/receivable';
import {
  build12MonthCashflowSeries,
  buildExpenseCategoryBreakdown,
  calculateTaxSummary,
  computeBillableHoursAmount,
  convertToBaseCurrency,
  getUpcomingExpenseRenewals,
} from '../../domain/finance/financeService';
import { getTodayDateString } from '../../domain/date/dateService';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { ClientModal } from '../../components/clients/ClientModal';
import { ExpenseModal } from '../../components/clients/ExpenseModal';
import { OneTimeIncomeModal } from '../../components/clients/OneTimeIncomeModal';
import { PaymentRecordModal } from '../../components/clients/PaymentRecordModal';
import { OverdueAlertBanner } from '../../components/clients/OverdueAlertBanner';
import { CashflowAreaChart } from '../../components/charts/CashflowAreaChart';
import { DonutBreakdownChart } from '../../components/charts/DonutBreakdownChart';
import styles from './ClientsView.module.css';

export const ClientsView: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { settings, updateSettings, setFeedback } = useTasks();
  const { confirm } = useDialog();

  const todayStr = getTodayDateString();
  const currentMonthKey = todayStr.slice(0, 7);

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [periodMode, setPeriodMode] = useState<'year' | 'month'>('year');
  const [ledgerTab, setLedgerTab] = useState<'expenses' | 'incomes' | 'receivables'>('expenses');
  const [query, setQuery] = useState('');

  const [clients, setClients] = useState<Client[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<OneTimeIncome[]>([]);
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [dueReceivableAlerts, setDueReceivableAlerts] = useState<Receivable[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [paymentMonth, setPaymentMonth] = useState<string | null>(null);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<OneTimeIncome | null>(null);

  const [receivableModalOpen, setReceivableModalOpen] = useState(false);
  const [editingReceivable, setEditingReceivable] = useState<Receivable | null>(null);
  const [recDesc, setRecDesc] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCurrency, setRecCurrency] = useState<CurrencyCode>('TRY');
  const [recDueDate, setRecDueDate] = useState(todayStr);

  const [financeModalOpen, setFinanceModalOpen] = useState(false);

  const financeSettings: FinanceSettings =
    settings.finance_settings || DEFAULT_FINANCE_SETTINGS;
  const baseSymbol = CURRENCY_SYMBOLS[financeSettings.base_currency] || '₺';

  const [draftBaseCurrency, setDraftBaseCurrency] = useState<CurrencyCode>(
    financeSettings.base_currency
  );
  const [draftUsdRate, setDraftUsdRate] = useState(
    String(financeSettings.rates_to_base.USD ?? 35)
  );
  const [draftEurRate, setDraftEurRate] = useState(
    String(financeSettings.rates_to_base.EUR ?? 38)
  );
  const [draftGbpRate, setDraftGbpRate] = useState(
    String(financeSettings.rates_to_base.GBP ?? 44)
  );
  const [draftVatRate, setDraftVatRate] = useState(
    String(financeSettings.default_vat_rate ?? 20)
  );
  const [draftWithholdingRate, setDraftWithholdingRate] = useState(
    String(financeSettings.default_withholding_rate ?? 15)
  );

  const refresh = useCallback(() => {
    const nextClients = localClientRepository.getClients();
    setClients(nextClients);
    setExpenses(localExpenseRepository.getExpenses());
    setIncomes(localIncomeRepository.getIncomes());
    setReceivables(localReceivableRepository.getVisibleForMonth(currentMonthKey));
    setDueReceivableAlerts(localReceivableRepository.getDueAlerts(todayStr));
    setFocusSessions(localFocusRepository.getSessions());
    setSelectedId((prev) =>
      prev && nextClients.some((c) => c.id === prev) ? prev : nextClients[0]?.id ?? null
    );
  }, [currentMonthKey, todayStr]);

  const openReceivableModal = (item: Receivable | null = null) => {
    setEditingReceivable(item);
    setRecDesc(item?.description || '');
    setRecAmount(item ? String(item.amount) : '');
    setRecCurrency(item?.currency || financeSettings.base_currency);
    setRecDueDate(item?.due_date || todayStr);
    setReceivableModalOpen(true);
  };

  const handleSaveReceivable = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(recAmount);
    if (!recDesc.trim() || !Number.isFinite(amt) || amt <= 0 || !recDueDate) return;
    if (editingReceivable) {
      localReceivableRepository.update(editingReceivable.id, {
        description: recDesc,
        amount: amt,
        currency: recCurrency,
        due_date: recDueDate,
      });
      setFeedback('Alacak güncellendi.');
    } else {
      localReceivableRepository.create({
        description: recDesc,
        amount: amt,
        currency: recCurrency,
        due_date: recDueDate,
      });
      setLedgerTab('receivables');
      setFeedback('Alacak eklendi.');
    }
    setReceivableModalOpen(false);
    setEditingReceivable(null);
    refresh();
  };

  useEffect(() => {
    refresh();
    window.addEventListener('dali:finance-changed', refresh);
    return () => window.removeEventListener('dali:finance-changed', refresh);
  }, [refresh]);

  const openFinanceModal = () => {
    setDraftBaseCurrency(financeSettings.base_currency);
    setDraftUsdRate(String(financeSettings.rates_to_base.USD ?? 35));
    setDraftEurRate(String(financeSettings.rates_to_base.EUR ?? 38));
    setDraftGbpRate(String(financeSettings.rates_to_base.GBP ?? 44));
    setDraftVatRate(String(financeSettings.default_vat_rate ?? 20));
    setDraftWithholdingRate(String(financeSettings.default_withholding_rate ?? 15));
    setFinanceModalOpen(true);
  };

  const handleSaveFinanceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextFinance: FinanceSettings = {
      base_currency: draftBaseCurrency,
      rates_to_base: {
        TRY: 1,
        USD: Math.max(0.01, parseFloat(draftUsdRate) || 35),
        EUR: Math.max(0.01, parseFloat(draftEurRate) || 38),
        GBP: Math.max(0.01, parseFloat(draftGbpRate) || 44),
      },
      default_vat_rate: Math.max(0, Math.min(100, parseFloat(draftVatRate) || 0)),
      default_withholding_rate: Math.max(
        0,
        Math.min(100, parseFloat(draftWithholdingRate) || 0)
      ),
    };
    await updateSettings({ finance_settings: nextFinance });
    setFinanceModalOpen(false);
    setFeedback('Kur ve vergi ayarları kaydedildi.');
  };

  const overdueAlerts = useMemo(
    () => localClientRepository.getOverdueAlerts(todayStr),
    [clients, todayStr]
  );

  const upcomingRenewals = useMemo(
    () => getUpcomingExpenseRenewals(expenses, todayStr, 14),
    [expenses, todayStr]
  );

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.contact_person || '').toLowerCase().includes(q)
    );
  }, [clients, query]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedId) ?? null,
    [clients, selectedId]
  );

  // Dönem finans özeti (Seçili Yıl veya Bu Ay)
  const periodFinancials = useMemo(() => {
    const matchKey = periodMode === 'month' ? currentMonthKey : `${year}-`;
    let grossInBase = 0;

    for (const c of clients) {
      for (const [mKey, rec] of Object.entries(c.records)) {
        if (!mKey.startsWith(matchKey)) continue;
        const paid = rec.installments.reduce((s, inst) => s + inst.amount, 0);
        grossInBase += convertToBaseCurrency(paid, c.currency, financeSettings);
      }
    }

    for (const inc of incomes) {
      if (inc.received_at.startsWith(matchKey)) {
        grossInBase += convertToBaseCurrency(inc.amount, inc.currency, financeSettings);
      }
    }

    let expenseInBase = 0;
    for (const exp of expenses) {
      if (exp.spent_at.startsWith(matchKey)) {
        expenseInBase += convertToBaseCurrency(exp.amount, exp.currency, financeSettings);
      }
    }

    return calculateTaxSummary({
      grossIncomeInBase: grossInBase,
      expensesInBase: expenseInBase,
      vatRatePercent: financeSettings.default_vat_rate,
      withholdingRatePercent: financeSettings.default_withholding_rate,
    });
  }, [clients, incomes, expenses, financeSettings, periodMode, currentMonthKey, year]);

  const cashflowSeries = useMemo(
    () => build12MonthCashflowSeries(clients, expenses, incomes, financeSettings),
    [clients, expenses, incomes, financeSettings]
  );

  const categorySlices = useMemo(
    () => buildExpenseCategoryBreakdown(expenses, financeSettings),
    [expenses, financeSettings]
  );

  // CRUD işleyicileri
  const handleSaveClient = (data: Omit<Client, 'id' | 'created_at' | 'records'>) => {
    if (editingClient) {
      localClientRepository.updateClient(editingClient.id, data);
      setFeedback('Kurum bilgileri güncellendi.');
    } else {
      const created = localClientRepository.createClient(data);
      setSelectedId(created.id);
      setFeedback('Yeni kurum eklendi.');
    }
    setClientModalOpen(false);
    setEditingClient(null);
    refresh();
  };

  const handleDeleteClient = async (client: Client) => {
    const ok = await confirm({
      title: 'Kurumu Sil',
      message: `${client.name} kurumunu ve geçmiş tahsilat kayıtlarını silmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localClientRepository.deleteClient(client.id);
    setFeedback('Kurum silindi.');
    refresh();
  };

  const handleSaveExpense = (data: Omit<Expense, 'id' | 'created_at'>) => {
    if (editingExpense) {
      localExpenseRepository.updateExpense(editingExpense.id, data);
      setFeedback('Gider kaydı güncellendi.');
    } else {
      localExpenseRepository.createExpense(data);
      setFeedback('Gider kaydedildi.');
    }
    setExpenseModalOpen(false);
    setEditingExpense(null);
    refresh();
  };

  const handleDeleteExpense = async (expense: Expense) => {
    const ok = await confirm({
      title: 'Gider Kaydını Sil',
      message: `${expense.title} giderini silmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localExpenseRepository.deleteExpense(expense.id);
    refresh();
  };

  const handleSaveIncome = (data: Omit<OneTimeIncome, 'id' | 'created_at'>) => {
    if (editingIncome) {
      localIncomeRepository.updateIncome(editingIncome.id, data);
      setFeedback('Gelir kaydı güncellendi.');
    } else {
      localIncomeRepository.createIncome(data);
      setFeedback('Ek gelir kaydedildi.');
    }
    setIncomeModalOpen(false);
    setEditingIncome(null);
    refresh();
  };

  const handleDeleteIncome = async (income: OneTimeIncome) => {
    const ok = await confirm({
      title: 'Gelir Kaydını Sil',
      message: `${income.title} gelirini silmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localIncomeRepository.deleteIncome(income.id);
    refresh();
  };

  const handleImportBillableHours = (
    clientId: string,
    yearMonth: string,
    amount: number,
    sessionIds: string[]
  ) => {
    localClientRepository.setTargetAmountForMonth(clientId, yearMonth, amount, {
      addAmount: true,
    });
    for (const sid of sessionIds) {
      localFocusRepository.updateSession(sid, { billed_month: yearMonth });
    }
    setFeedback(`${sessionIds.length} odak seansı ${yearMonth} dönemine aktarıldı.`);
    refresh();
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="FİNANS & MÜŞTERİLER"
        title="Müşteriler & Nakit Akışı"
        subtitle="Çoklu döviz dönüşümü, vergi rezervi, abonelik takibi ve kurum tahsilatları"
        icon={<Wallet size={20} />}
        actions={
          <div className={styles.headerActionGroup}>
            {onBack && (
              <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={onBack}>
                Bugüne Dön
              </Button>
            )}
            <div className={styles.yearStepper}>
              <button
                type="button"
                className={styles.yearBtn}
                onClick={() => setYear((y) => y - 1)}
                aria-label="Önceki yıl"
              >
                <ChevronLeft size={15} />
              </button>
              <span className={styles.yearLabel}>{year}</span>
              <button
                type="button"
                className={styles.yearBtn}
                onClick={() => setYear((y) => y + 1)}
                aria-label="Sonraki yıl"
              >
                <ChevronRight size={15} />
              </button>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<Settings2 size={15} />}
              onClick={openFinanceModal}
            >
              Kurlar & Vergi ({financeSettings.base_currency})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Clock size={15} />}
              onClick={() => openReceivableModal(null)}
            >
              Alacak ekle
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Sparkles size={15} />}
              onClick={() => {
                setEditingIncome(null);
                setIncomeModalOpen(true);
              }}
            >
              Gelir ekle
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
            >
              Gider ekle
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => {
                setEditingClient(null);
                setClientModalOpen(true);
              }}
            >
              Kurum ekle
            </Button>
          </div>
        }
      />

      {overdueAlerts.length > 0 && (
        <OverdueAlertBanner
          alerts={overdueAlerts}
          onOpenPaymentModal={(clientId, monthStr) => {
            setSelectedId(clientId);
            setPaymentMonth(monthStr);
          }}
        />
      )}

      {dueReceivableAlerts.length > 0 && (
        <div
          className={styles.renewalBanner}
          style={{
            borderColor: 'color-mix(in srgb, var(--danger, #e5484d) 45%, var(--border))',
            background: 'color-mix(in srgb, var(--danger, #e5484d) 9%, var(--glass-elevated))',
          }}
        >
          <div className={styles.renewalHeader}>
            <span className={styles.renewalTitle} style={{ color: 'var(--danger, #e5484d)' }}>
              <Bell size={16} /> Vadesi Gelen / Geciken Alacaklar ({dueReceivableAlerts.length})
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setLedgerTab('receivables')}
            >
              Alacaklara Git
            </Button>
          </div>
          <div className={styles.renewalList}>
            {dueReceivableAlerts.map((rec) => {
              const sym = CURRENCY_SYMBOLS[rec.currency] || '₺';
              const isOverdue = rec.due_date < todayStr;
              return (
                <div key={rec.id} className={styles.renewalItem}>
                  <div className={styles.renewalMeta}>
                    <strong>{rec.description}</strong>
                    <span>
                      Son ödeme: {rec.due_date} ({isOverdue ? 'Gecikti!' : 'Bugün son gün'}) ·{' '}
                      {rec.amount.toLocaleString('tr-TR')} {sym}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.renewalAction}
                    onClick={() => {
                      localReceivableRepository.markReceived(rec.id, todayStr);
                      setFeedback(`${rec.description} alındı olarak işaretlendi.`);
                      refresh();
                    }}
                  >
                    <CheckCircle2 size={12} /> Alındı İşaretle
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {upcomingRenewals.length > 0 && (
        <div className={styles.renewalBanner}>
          <div className={styles.renewalHeader}>
            <span className={styles.renewalTitle}>
              <Bell size={16} /> Yaklaşan Yinelenen Abonelik Ödemeleri (14 Gün)
            </span>
          </div>
          <div className={styles.renewalList}>
            {upcomingRenewals.map((exp) => {
              const sym = CURRENCY_SYMBOLS[exp.currency] || '₺';
              const inBase = convertToBaseCurrency(exp.amount, exp.currency, financeSettings);
              return (
                <div key={exp.id} className={styles.renewalItem}>
                  <div className={styles.renewalMeta}>
                    <strong>{exp.title}</strong>
                    <span>
                      Yenileme: {exp.next_renewal_date} · {exp.amount.toLocaleString('tr-TR')} {sym}
                      {exp.currency !== financeSettings.base_currency &&
                        ` (≈ ${inBase.toLocaleString('tr-TR')} ${baseSymbol})`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.renewalAction}
                    onClick={() => {
                      localExpenseRepository.recordRecurringRenewal(exp.id, todayStr);
                      setFeedback(`${exp.title} ödemesi işlendi ve sonraki döneme taşındı.`);
                      refresh();
                    }}
                  >
                    <RefreshCw size={12} /> Ödendi İşaretle
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className={styles.kpiToolbar}>
        <h2 className={styles.sectionHeading}>
          Finansal Özet ({periodMode === 'month' ? 'Bu Ay' : `${year} Yılı`} ·{' '}
          {financeSettings.base_currency})
        </h2>
        <SegmentedControl
          value={periodMode}
          onChange={setPeriodMode}
          options={[
            { value: 'year', label: `${year} Toplam` },
            { value: 'month', label: 'Bu Ay' },
          ]}
        />
      </div>

      <div className={styles.kpiGrid}>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Brüt Tahsilat</span>
          <span className={`${styles.kpiValue} ${styles.kpiValueSuccess}`}>
            {Math.round(periodFinancials.grossIncome).toLocaleString('tr-TR')} {baseSymbol}
          </span>
          <span className={styles.kpiSub}>Kurum tahsilatları + tek seferlik gelirler</span>
        </Card>

        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Toplam Gider</span>
          <span className={`${styles.kpiValue} ${styles.kpiValueDanger}`}>
            {Math.round(periodFinancials.expenses).toLocaleString('tr-TR')} {baseSymbol}
          </span>
          <span className={styles.kpiSub}>
            Net nakit: {Math.round(periodFinancials.netCashflow).toLocaleString('tr-TR')}{' '}
            {baseSymbol}
          </span>
        </Card>

        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Tahmini Vergi & KDV Rezervi</span>
          <span className={styles.kpiValue}>
            {Math.round(
              periodFinancials.estimatedVatReserve +
                periodFinancials.estimatedIncomeTaxReserve
            ).toLocaleString('tr-TR')}{' '}
            {baseSymbol}
          </span>
          <span className={styles.kpiSub}>
            KDV (%{financeSettings.default_vat_rate}):{' '}
            {Math.round(periodFinancials.estimatedVatReserve).toLocaleString('tr-TR')}{' '}
            {baseSymbol} · Stopaj (%{financeSettings.default_withholding_rate}):{' '}
            {Math.round(periodFinancials.estimatedIncomeTaxReserve).toLocaleString('tr-TR')}{' '}
            {baseSymbol}
          </span>
        </Card>

        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Vergi Sonrası Cebine Kalan</span>
          <span className={`${styles.kpiValue} ${styles.kpiValueAccent}`}>
            {Math.round(periodFinancials.takeHomeAfterTax).toLocaleString('tr-TR')}{' '}
            {baseSymbol}
          </span>
          <span className={styles.kpiSub}>
            Kâr marjı:{' '}
            {periodFinancials.grossIncome > 0
              ? Math.round(
                  (periodFinancials.takeHomeAfterTax / periodFinancials.grossIncome) * 100
                )
              : 0}
            %
          </span>
        </Card>
      </div>

      <div className={styles.chartsGrid}>
        <Card>
          <div className={styles.chartCardTitle}>
            <h3>12 Aylık Nakit Akışı</h3>
            <span>Baz Para Birimi: {financeSettings.base_currency}</span>
          </div>
          <CashflowAreaChart data={cashflowSeries} currencySymbol={baseSymbol} />
        </Card>

        <Card>
          <div className={styles.chartCardTitle}>
            <h3>Gider Kategori Dağılımı</h3>
            <span>{expenses.length} kayıt</span>
          </div>
          <DonutBreakdownChart slices={categorySlices} currencySymbol={baseSymbol} />
        </Card>
      </div>

      <div className={styles.clientsHeader}>
        <h2 className={styles.sectionHeading}>Kurum Portföyü ({filteredClients.length})</h2>
        <div className={styles.searchBox}>
          <Search size={15} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Kurum veya yetkili ara..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredClients.length === 0 ? (
        <EmptyState
          icon={<Building2 size={24} />}
          title={query ? 'Eşleşen kurum bulunamadı' : 'Henüz kurum eklenmemiş'}
          description="Hizmet verdiğiniz kurumları ekleyin; ödeme dönemlerini, fatura numaralarını ve saatlik eforları burada takip edin."
          action={
            !query ? (
              <Button
                variant="primary"
                icon={<Plus size={16} />}
                onClick={() => {
                  setEditingClient(null);
                  setClientModalOpen(true);
                }}
              >
                İlk kurumu ekle
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={styles.clientGrid}>
            {filteredClients.map((client) => {
              const sym = CURRENCY_SYMBOLS[client.currency] || '₺';
              const isSelected = selectedClient?.id === client.id;
              const modelLabel =
                client.billing_model === 'hourly'
                  ? `Saatlik (${(client.hourly_rate || 0).toLocaleString('tr-TR')} ${sym}/sa)`
                  : client.is_variable_fee
                    ? 'Değişken Ücret'
                    : `${client.monthly_retainer.toLocaleString('tr-TR')} ${sym}/ay`;
              const unbilled = client.hourly_rate
                ? computeBillableHoursAmount(
                    focusSessions,
                    client.id,
                    client.hourly_rate,
                    currentMonthKey
                  )
                : null;

              return (
                <Card
                  key={client.id}
                  interactive
                  onClick={() => setSelectedId(client.id)}
                  className={`${styles.clientCard} ${isSelected ? styles.clientCardActive : ''}`}
                >
                  <div className={styles.clientCardTop}>
                    <div>
                      <div className={styles.clientName}>{client.name}</div>
                      <div className={styles.clientSub}>
                        {client.contact_person || 'Yetkili belirtilmemiş'} · Her ay{' '}
                        {client.billing_start_day}-{client.billing_end_day}
                      </div>
                    </div>
                    <Badge
                      tone={
                        client.status === 'active'
                          ? 'success'
                          : client.status === 'paused'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {client.status === 'active'
                        ? 'Aktif'
                        : client.status === 'paused'
                          ? 'Duraklatıldı'
                          : 'Arşiv'}
                    </Badge>
                  </div>

                  <div className={styles.clientCardBottom}>
                    <span className={styles.clientRate}>{modelLabel}</span>
                    {unbilled && unbilled.unbilledMinutes > 0 && (
                      <span className={styles.unbilledPill}>
                        {unbilled.unbilledHours} sa faturalanmadı
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {selectedClient && (
            <Card>
              <div className={styles.detailHeader}>
                <div className={styles.detailMeta}>
                  <span className={styles.eyebrow}>AYLIK TAHSİLAT TAKİBİ</span>
                  <h3 className={styles.detailTitle}>
                    {selectedClient.name} · {year}
                  </h3>
                </div>
                <div className={styles.detailActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Edit2 size={14} />}
                    onClick={() => {
                      setEditingClient(selectedClient);
                      setClientModalOpen(true);
                    }}
                  >
                    Düzenle
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    onClick={() => handleDeleteClient(selectedClient)}
                  >
                    Sil
                  </Button>
                </div>
              </div>

              <div className={styles.monthsGrid}>
                {MONTH_NAMES_TR.map((mName, idx) => {
                  const mKey = `${year}-${String(idx + 1).padStart(2, '0')}`;
                  const rec = selectedClient.records[mKey];
                  const paid = rec
                    ? rec.installments.reduce((sum, i) => sum + i.amount, 0)
                    : 0;
                  const target =
                    rec?.target_amount ??
                    (selectedClient.is_variable_fee ? 0 : selectedClient.monthly_retainer);
                  const sym = CURRENCY_SYMBOLS[selectedClient.currency] || '₺';
                  const statusClass =
                    rec?.status === 'paid'
                      ? styles.monthPaid
                      : rec?.status === 'partial'
                        ? styles.monthPartial
                        : '';

                  return (
                    <button
                      key={mKey}
                      type="button"
                      className={`${styles.monthCell} ${statusClass}`}
                      onClick={() => setPaymentMonth(mKey)}
                    >
                      <div className={styles.monthNameRow}>
                        <span>{mName}</span>
                        {rec?.is_invoiced && <FileCheck2 size={13} color="var(--success)" />}
                      </div>
                      <div className={styles.monthAmount}>
                        {paid.toLocaleString('tr-TR')} {sym}
                      </div>
                      <div className={styles.monthStatusText}>
                        {target > 0
                          ? `Hedef: ${target.toLocaleString('tr-TR')} ${sym}`
                          : 'Değişken'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}

      <Card>
        <div className={styles.ledgerHeader}>
          <h2 className={styles.sectionHeading}>Nakit Akışı Hareketleri</h2>
          <SegmentedControl
            value={ledgerTab}
            onChange={setLedgerTab}
            options={[
              { value: 'expenses', label: `İşletme Giderleri (${expenses.length})` },
              { value: 'incomes', label: `Tek Seferlik Gelirler (${incomes.length})` },
              {
                value: 'receivables',
                label: `Alacaklar (${receivables.filter((r) => r.status === 'pending').length})`,
              },
            ]}
          />
        </div>

        {ledgerTab === 'expenses' ? (
          expenses.length === 0 ? (
            <div className={styles.emptyLedger}>Henüz işletme gideri kaydedilmemiş.</div>
          ) : (
            <div className={styles.ledgerList}>
              {expenses.map((exp) => {
                const sym = CURRENCY_SYMBOLS[exp.currency] || '₺';
                const inBase = convertToBaseCurrency(
                  exp.amount,
                  exp.currency,
                  financeSettings
                );
                return (
                  <div key={exp.id} className={styles.ledgerRow}>
                    <div className={styles.ledgerLeft}>
                      <div className={styles.ledgerTitleRow}>
                        <span className={styles.ledgerTitle}>{exp.title}</span>
                        <Badge>{EXPENSE_CATEGORY_LABELS[exp.category]}</Badge>
                        {exp.is_recurring && (
                          <Badge tone="accent">
                            {exp.recurrence_cycle === 'yearly' ? 'Yıllık SaaS' : 'Aylık SaaS'}
                          </Badge>
                        )}
                      </div>
                      <div className={styles.ledgerMeta}>
                        {exp.spent_at}
                        {exp.vendor ? ` · ${exp.vendor}` : ''}
                        {exp.is_recurring && exp.next_renewal_date
                          ? ` · Sonraki yenileme: ${exp.next_renewal_date}`
                          : ''}
                      </div>
                    </div>

                    <div className={styles.ledgerRight}>
                      <div className={styles.ledgerAmounts}>
                        <span className={styles.ledgerAmountExpense}>
                          -{exp.amount.toLocaleString('tr-TR')} {sym}
                        </span>
                        {exp.currency !== financeSettings.base_currency && (
                          <span className={styles.ledgerBaseSub}>
                            ≈ {inBase.toLocaleString('tr-TR')} {baseSymbol}
                          </span>
                        )}
                      </div>
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label="Gideri düzenle"
                          onClick={() => {
                            setEditingExpense(exp);
                            setExpenseModalOpen(true);
                          }}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtnDanger}
                          aria-label="Gideri sil"
                          onClick={() => handleDeleteExpense(exp)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : ledgerTab === 'receivables' ? (
          receivables.length === 0 ? (
            <div className={styles.emptyLedger}>
              Bekleyen veya bu ay tahsil edilen alacak bulunmuyor.
            </div>
          ) : (
            <div className={styles.ledgerList}>
              {receivables.map((rec) => {
                const sym = CURRENCY_SYMBOLS[rec.currency] || '₺';
                const inBase = convertToBaseCurrency(
                  rec.amount,
                  rec.currency,
                  financeSettings
                );
                const isPending = rec.status === 'pending';
                const isOverdue = isPending && rec.due_date < todayStr;
                const isDueToday = isPending && rec.due_date === todayStr;

                return (
                  <div key={rec.id} className={styles.ledgerRow}>
                    <div className={styles.ledgerLeft}>
                      <div className={styles.ledgerTitleRow}>
                        <span className={styles.ledgerTitle}>{rec.description}</span>
                        {isPending ? (
                          <Badge tone={isOverdue ? 'danger' : isDueToday ? 'warning' : 'neutral'}>
                            {isOverdue
                              ? 'Gecikti'
                              : isDueToday
                                ? 'Bugün Son Gün'
                                : 'Bekleniyor'}
                          </Badge>
                        ) : (
                          <Badge tone="success">Alındı ({rec.received_date})</Badge>
                        )}
                      </div>
                      <div className={styles.ledgerMeta}>
                        Son ödeme tarihi: {rec.due_date}
                        {!isPending && ' · Gelecek ayda otomatik gizlenir'}
                      </div>
                    </div>

                    <div className={styles.ledgerRight}>
                      <div className={styles.ledgerAmounts}>
                        <span
                          className={styles.ledgerAmountIncome}
                          style={isPending ? { color: 'var(--text-primary)' } : undefined}
                        >
                          {rec.amount.toLocaleString('tr-TR')} {sym}
                        </span>
                        {rec.currency !== financeSettings.base_currency && (
                          <span className={styles.ledgerBaseSub}>
                            ≈ {inBase.toLocaleString('tr-TR')} {baseSymbol}
                          </span>
                        )}
                      </div>
                      <div className={styles.rowActions}>
                        {isPending ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<CheckCircle2 size={12} />}
                            onClick={() => {
                              localReceivableRepository.markReceived(rec.id, todayStr);
                              setFeedback(`${rec.description} alındı olarak işaretlendi.`);
                              refresh();
                            }}
                          >
                            Alındı
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              localReceivableRepository.markPending(rec.id);
                              refresh();
                            }}
                          >
                            Geri Al
                          </Button>
                        )}
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label="Alacağı düzenle"
                          onClick={() => openReceivableModal(rec)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtnDanger}
                          aria-label="Alacağı sil"
                          onClick={() => {
                            localReceivableRepository.remove(rec.id);
                            setFeedback('Alacak silindi.');
                            refresh();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : incomes.length === 0 ? (
          <div className={styles.emptyLedger}>Henüz tek seferlik gelir kaydedilmemiş.</div>
        ) : (
          <div className={styles.ledgerList}>
            {incomes.map((inc) => {
              const sym = CURRENCY_SYMBOLS[inc.currency] || '₺';
              const inBase = convertToBaseCurrency(
                inc.amount,
                inc.currency,
                financeSettings
              );
              return (
                <div key={inc.id} className={styles.ledgerRow}>
                  <div className={styles.ledgerLeft}>
                    <div className={styles.ledgerTitleRow}>
                      <span className={styles.ledgerTitle}>{inc.title}</span>
                      <Badge tone="success">{INCOME_CATEGORY_LABELS[inc.category]}</Badge>
                    </div>
                    <div className={styles.ledgerMeta}>
                      {inc.received_at}
                      {inc.source ? ` · ${inc.source}` : ''}
                    </div>
                  </div>

                  <div className={styles.ledgerRight}>
                    <div className={styles.ledgerAmounts}>
                      <span className={styles.ledgerAmountIncome}>
                        +{inc.amount.toLocaleString('tr-TR')} {sym}
                      </span>
                      {inc.currency !== financeSettings.base_currency && (
                        <span className={styles.ledgerBaseSub}>
                          ≈ {inBase.toLocaleString('tr-TR')} {baseSymbol}
                        </span>
                      )}
                    </div>
                    <div className={styles.rowActions}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label="Geliri düzenle"
                        onClick={() => {
                          setEditingIncome(inc);
                          setIncomeModalOpen(true);
                        }}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtnDanger}
                        aria-label="Geliri sil"
                        onClick={() => handleDeleteIncome(inc)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {clientModalOpen && (
        <ClientModal
          client={editingClient}
          onClose={() => {
            setClientModalOpen(false);
            setEditingClient(null);
          }}
          onSave={handleSaveClient}
        />
      )}

      {expenseModalOpen && (
        <ExpenseModal
          todayStr={todayStr}
          expense={editingExpense}
          clients={clients}
          onClose={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
          }}
          onSave={handleSaveExpense}
        />
      )}

      {incomeModalOpen && (
        <OneTimeIncomeModal
          todayStr={todayStr}
          income={editingIncome}
          onClose={() => {
            setIncomeModalOpen(false);
            setEditingIncome(null);
          }}
          onSave={handleSaveIncome}
        />
      )}

      <Modal
        isOpen={receivableModalOpen}
        onClose={() => {
          setReceivableModalOpen(false);
          setEditingReceivable(null);
        }}
        title={editingReceivable ? 'Alacağı Düzenle' : 'Yeni Alacak Ekle'}
        subtitle="Son ödeme tarihine kadar alındı işaretlenmezse uyarı alırsın; alındı işaretlenenler bir sonraki ayda gizlenir."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setReceivableModalOpen(false);
                setEditingReceivable(null);
              }}
            >
              Vazgeç
            </Button>
            <Button variant="primary" type="submit" form="receivable-form">
              Kaydet
            </Button>
          </>
        }
      >
        <form id="receivable-form" onSubmit={handleSaveReceivable} className={styles.modalForm}>
          <label className={styles.fieldLabel}>
            <span>Açıklama (Kişi / Kurum / İş)</span>
            <input
              type="text"
              required
              className={styles.input}
              placeholder="Örn. Ahmet Bey Danışmanlık Bedeli"
              value={recDesc}
              onChange={(e) => setRecDesc(e.target.value)}
            />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 10 }}>
            <label className={styles.fieldLabel}>
              <span>Alınacak Tutar</span>
              <input
                type="number"
                required
                min="0.01"
                step="any"
                className={styles.input}
                placeholder="0.00"
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
              />
            </label>
            <label className={styles.fieldLabel}>
              <span>Para Birimi</span>
              <select
                className={styles.input}
                value={recCurrency}
                onChange={(e) => setRecCurrency(e.target.value as CurrencyCode)}
              >
                <option value="TRY">TRY (₺)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
          </div>
          <label className={styles.fieldLabel}>
            <span>Son Ödeme Tarihi</span>
            <input
              type="date"
              required
              className={styles.input}
              value={recDueDate}
              onChange={(e) => setRecDueDate(e.target.value)}
            />
          </label>
        </form>
      </Modal>

      {selectedClient && paymentMonth && (
        <PaymentRecordModal
          client={selectedClient}
          yearMonth={paymentMonth}
          todayStr={todayStr}
          focusSessions={focusSessions}
          onClose={() => setPaymentMonth(null)}
          onAddPayment={(amount, date, note, method) => {
            localClientRepository.addPayment(
              selectedClient.id,
              paymentMonth,
              amount,
              date,
              note,
              method
            );
            refresh();
          }}
          onMarkFullPaid={() => {
            localClientRepository.markMonthFullyPaid(
              selectedClient.id,
              paymentMonth,
              todayStr
            );
            refresh();
          }}
          onResetPayment={() => {
            localClientRepository.resetMonthPayment(selectedClient.id, paymentMonth);
            refresh();
          }}
          onToggleInvoice={(invoice) => {
            localClientRepository.toggleInvoiceStatus(
              selectedClient.id,
              paymentMonth,
              invoice
            );
            refresh();
          }}
          onSaveMonthNotes={(notes) => {
            localClientRepository.saveMonthNotes(selectedClient.id, paymentMonth, notes);
            refresh();
          }}
          onSetMonthCollectionIncomplete={(incomplete, remainingAmount) => {
            localClientRepository.setMonthCollectionIncomplete(
              selectedClient.id,
              paymentMonth,
              incomplete,
              remainingAmount
            );
            refresh();
          }}
          onUpdateInstallment={(installmentId: string, updates: Partial<PaymentInstallment>) => {
            localClientRepository.updateInstallment(
              selectedClient.id,
              paymentMonth,
              installmentId,
              updates
            );
            refresh();
          }}
          onDeleteInstallment={(installmentId: string) => {
            localClientRepository.deleteInstallment(
              selectedClient.id,
              paymentMonth,
              installmentId
            );
            refresh();
          }}
          onImportBillableHours={(amount, sessionIds) =>
            handleImportBillableHours(selectedClient.id, paymentMonth, amount, sessionIds)
          }
        />
      )}

      <Modal
        isOpen={financeModalOpen}
        onClose={() => setFinanceModalOpen(false)}
        title="Döviz Kurları & Vergi Oranları"
        subtitle="Çoklu para birimi dönüştürme ve tahmini vergi rezervi hesaplamaları"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinanceModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" type="submit" form="finance-settings-form">
              Ayarları Kaydet
            </Button>
          </>
        }
      >
        <form
          id="finance-settings-form"
          className={styles.settingsForm}
          onSubmit={handleSaveFinanceSettings}
        >
          <div className={styles.settingsField}>
            <label>Ana Raporlama Para Birimi</label>
            <select
              value={draftBaseCurrency}
              onChange={(e) => setDraftBaseCurrency(e.target.value as CurrencyCode)}
            >
              <option value="TRY">TRY (₺)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>

          <div className={styles.settingsGrid}>
            <div className={styles.settingsField}>
              <label>1 USD = (TRY)</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={draftUsdRate}
                onChange={(e) => setDraftUsdRate(e.target.value)}
              />
            </div>
            <div className={styles.settingsField}>
              <label>1 EUR = (TRY)</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={draftEurRate}
                onChange={(e) => setDraftEurRate(e.target.value)}
              />
            </div>
            <div className={styles.settingsField}>
              <label>1 GBP = (TRY)</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={draftGbpRate}
                onChange={(e) => setDraftGbpRate(e.target.value)}
              />
            </div>
            <div className={styles.settingsField}>
              <label>Varsayılan KDV (%)</label>
              <input
                type="number"
                step="any"
                min="0"
                max="100"
                value={draftVatRate}
                onChange={(e) => setDraftVatRate(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.settingsField}>
            <label>Tahmini Gelir Vergisi / Stopaj (%)</label>
            <input
              type="number"
              step="any"
              min="0"
              max="100"
              value={draftWithholdingRate}
              onChange={(e) => setDraftWithholdingRate(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
