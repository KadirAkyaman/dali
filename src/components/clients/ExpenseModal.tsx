import React, { useEffect, useState } from 'react';
import { Receipt, X } from 'lucide-react';
import { Client, CURRENCY_SYMBOLS, CurrencyCode } from '../../types/client';
import { Expense, ExpenseCategory, EXPENSE_CATEGORY_LABELS } from '../../types/expense';
import styles from './ExpenseModal.module.css';

interface ExpenseModalProps {
  todayStr: string;
  expense?: Expense | null;
  clients?: Client[];
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id' | 'created_at'>) => void;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  todayStr,
  expense,
  clients = [],
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(expense?.title || '');
  const [vendor, setVendor] = useState(expense?.vendor || '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [currency, setCurrency] = useState<CurrencyCode>(expense?.currency || 'TRY');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category || 'software');
  const [spentAt, setSpentAt] = useState(expense?.spent_at || todayStr);
  const [note, setNote] = useState(expense?.note || '');
  const [isRecurring, setIsRecurring] = useState(Boolean(expense?.is_recurring));
  const [recurrenceCycle, setRecurrenceCycle] = useState<'monthly' | 'yearly'>(
    expense?.recurrence_cycle || 'monthly'
  );
  const [nextRenewalDate, setNextRenewalDate] = useState(
    expense?.next_renewal_date || todayStr
  );
  const [vatRate, setVatRate] = useState(
    expense?.vat_rate != null ? String(expense.vat_rate) : ''
  );
  const [clientId, setClientId] = useState(expense?.client_id || '');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!title.trim()) {
      setError('Lütfen gider açıklaması girin.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Geçerli bir tutar girin.');
      return;
    }

    const parsedVat = vatRate.trim() ? parseFloat(vatRate) : null;

    onSave({
      title: title.trim(),
      vendor: vendor.trim() || null,
      amount: numericAmount,
      currency,
      category,
      spent_at: spentAt || todayStr,
      note: note.trim() || null,
      is_recurring: isRecurring,
      recurrence_cycle: isRecurring ? recurrenceCycle : null,
      next_renewal_date: isRecurring ? (nextRenewalDate || spentAt || todayStr) : null,
      vat_rate: parsedVat != null && Number.isFinite(parsedVat) ? parsedVat : null,
      client_id: clientId || null,
      project_id: expense?.project_id || null,
    });
  };

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form className={styles.modal} onSubmit={submit}>
        <div className={styles.header}>
          <div className={styles.headerIcon}>
            <Receipt size={18} />
          </div>
          <div className={styles.headerCopy}>
            <strong>{expense ? 'Gider Kaydını Düzenle' : 'Gider ekle'}</strong>
            <span>Yazılım, abonelik, ekipman veya operasyon harcamaları</span>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className={styles.body}>
          {error && <div className={styles.error}>{error}</div>}

          <label className={styles.field}>
            <span>Gider açıklaması *</span>
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError('');
              }}
              placeholder="Örn: Adobe Creative Cloud / Figma Pro"
              autoFocus
            />
          </label>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Tutar *</span>
              <div className={styles.amountInput}>
                <b>{CURRENCY_SYMBOLS[currency]}</b>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0"
                />
              </div>
            </label>
            <label className={styles.field}>
              <span>Para birimi</span>
              <select
                value={currency}
                onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
              >
                <option value="TRY">TRY (₺)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
          </div>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Kategori</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Tarih</span>
              <input
                type="date"
                value={spentAt}
                onChange={(event) => setSpentAt(event.target.value)}
              />
            </label>
          </div>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>
                Tedarikçi / Platform <small>(opsiyonel)</small>
              </span>
              <input
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                placeholder="Örn: Figma / OpenAI / Turkcell"
              />
            </label>
            <label className={styles.field}>
              <span>
                KDV % <small>(opsiyonel)</small>
              </span>
              <input
                type="number"
                min="0"
                max="100"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                placeholder="20"
              />
            </label>
          </div>

          {clients.length > 0 && (
            <label className={styles.field}>
              <span>
                İlişkili Kurum <small>(opsiyonel)</small>
              </span>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Genel işletme gideri</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className={styles.recurringBox}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
              />
              <span>Yinelenen Abonelik / SaaS Gideri</span>
            </label>

            {isRecurring && (
              <div className={styles.row}>
                <label className={styles.field}>
                  <span>Döngü</span>
                  <select
                    value={recurrenceCycle}
                    onChange={(e) => setRecurrenceCycle(e.target.value as 'monthly' | 'yearly')}
                  >
                    <option value="monthly">Aylık</option>
                    <option value="yearly">Yıllık</option>
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Sonraki Yenileme Tarihi</span>
                  <input
                    type="date"
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                  />
                </label>
              </div>
            )}
          </div>

          <label className={styles.field}>
            <span>Not</span>
            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Fatura no, proje veya abonelik notu..."
            />
          </label>
        </div>

        <div className={styles.footer}>
          <button type="button" className={styles.cancel} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className={styles.save}>
            {expense ? 'Değişiklikleri kaydet' : 'Gideri kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
};
