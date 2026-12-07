import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { CURRENCY_SYMBOLS, CurrencyCode } from '../../types/client';
import { IncomeCategory, INCOME_CATEGORY_LABELS, OneTimeIncome } from '../../types/income';
import styles from './ExpenseModal.module.css';
import { ModernSelect } from '../ui/ModernSelect';

interface OneTimeIncomeModalProps {
  todayStr: string;
  income?: OneTimeIncome | null;
  onClose: () => void;
  onSave: (data: Omit<OneTimeIncome, 'id' | 'created_at'>) => void;
}

export const OneTimeIncomeModal: React.FC<OneTimeIncomeModalProps> = ({
  todayStr,
  income,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(income?.title || '');
  const [source, setSource] = useState(income?.source || '');
  const [amount, setAmount] = useState(income ? String(income.amount) : '');
  const [currency, setCurrency] = useState<CurrencyCode>(income?.currency || 'TRY');
  const [category, setCategory] = useState<IncomeCategory>(income?.category || 'freelance');
  const [receivedAt, setReceivedAt] = useState(income?.received_at || todayStr);
  const [note, setNote] = useState(income?.note || '');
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
      setError('Lütfen gelir açıklaması girin.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Geçerli bir tutar girin.');
      return;
    }

    onSave({
      title: title.trim(),
      source: source.trim() || null,
      amount: numericAmount,
      currency,
      category,
      received_at: receivedAt || todayStr,
      note: note.trim() || null,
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
          <div className={`${styles.headerIcon} ${styles.headerIconSuccess}`}>
            <Sparkles size={18} />
          </div>
          <div className={styles.headerCopy}>
            <strong>{income ? 'Gelir Kaydını Düzenle' : 'Tek seferlik gelir ekle'}</strong>
            <span>Proje bazlı iş, danışmanlık, ürün satışı veya ek gelir</span>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className={styles.body}>
          {error && <div className={styles.error}>{error}</div>}

          <label className={styles.field}>
            <span>Gelir açıklaması *</span>
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError('');
              }}
              placeholder="Örn: Tek seferlik web tasarım"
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
              <ModernSelect
                fullWidth
                ariaLabel="Para birimi"
                value={currency}
                onChange={(val) => setCurrency(val as CurrencyCode)}
                options={[
                  { value: 'TRY', label: 'TRY (₺)' },
                  { value: 'USD', label: 'USD ($)' },
                  { value: 'EUR', label: 'EUR (€)' },
                  { value: 'GBP', label: 'GBP (£)' },
                ]}
              />
            </label>
          </div>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Kategori</span>
              <ModernSelect
                fullWidth
                ariaLabel="Kategori"
                value={category}
                onChange={(val) => setCategory(val as IncomeCategory)}
                options={Object.entries(INCOME_CATEGORY_LABELS).map(([key, label]) => ({
                  value: key,
                  label,
                }))}
              />
            </label>
            <label className={styles.field}>
              <span>Tahsilat tarihi</span>
              <input
                type="date"
                value={receivedAt}
                onChange={(event) => setReceivedAt(event.target.value)}
              />
            </label>
          </div>

          <label className={styles.field}>
            <span>
              Kaynak / kişi <small>(opsiyonel)</small>
            </span>
            <input
              value={source}
              onChange={(event) => setSource(event.target.value)}
              placeholder="Örn: Referans müşteri"
            />
          </label>

          <label className={styles.field}>
            <span>Not</span>
            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ödeme yöntemi veya fatura bilgisi..."
            />
          </label>
        </div>

        <div className={styles.footer}>
          <button type="button" className={styles.cancel} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className={styles.save}>
            {income ? 'Değişiklikleri kaydet' : 'Geliri kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
};
