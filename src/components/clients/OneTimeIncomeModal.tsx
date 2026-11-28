import React, { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { CURRENCY_SYMBOLS, CurrencyCode } from '../../types/client';
import { IncomeCategory, INCOME_CATEGORY_LABELS, OneTimeIncome } from '../../types/income';
import styles from './ExpenseModal.module.css';

interface OneTimeIncomeModalProps {
  todayStr: string;
  onClose: () => void;
  onSave: (income: Omit<OneTimeIncome, 'id' | 'created_at'>) => void;
}

export const OneTimeIncomeModal: React.FC<OneTimeIncomeModalProps> = ({ todayStr, onClose, onSave }) => {
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [category, setCategory] = useState<IncomeCategory>('freelance');
  const [receivedAt, setReceivedAt] = useState(todayStr);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!title.trim()) { setError('Gelir için kısa bir açıklama yaz.'); return; }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) { setError('Tutar sıfırdan büyük olmalı.'); return; }
    onSave({ title: title.trim(), source: source.trim() || null, amount: parsedAmount, currency, category, received_at: receivedAt, note: note.trim() || null });
  };

  return <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className={styles.modal} onSubmit={submit}>
      <header className={styles.header}><div className={styles.headerIcon} style={{ color: 'var(--success)', background: 'var(--success-soft)' }}><ArrowUpRight size={18}/></div><div className={styles.headerCopy}><strong>Tek seferlik gelir ekle</strong><span>Kurumun aylık ücretinden bağımsız, bir defalık tahsilat</span></div><button type="button" className={styles.close} onClick={onClose} aria-label="Kapat"><X size={17}/></button></header>
      <div className={styles.body}>
        {error && <div className={styles.error}>{error}</div>}
        <label className={styles.field}><span>Gelir açıklaması *</span><input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Landing page tasarım ödemesi"/></label>
        <div className={styles.row}>
          <label className={styles.field}><span>Tutar *</span><div className={styles.amountInput}><b>{CURRENCY_SYMBOLS[currency]}</b><input type="number" min="0.01" step="any" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00"/></div></label>
          <label className={styles.field}><span>Para birimi</span><select value={currency} onChange={(event) => setCurrency(event.target.value as CurrencyCode)}><option value="TRY">TRY · ₺</option><option value="USD">USD · $</option><option value="EUR">EUR · €</option><option value="GBP">GBP · £</option></select></label>
        </div>
        <div className={styles.row}>
          <label className={styles.field}><span>Gelir türü</span><select value={category} onChange={(event) => setCategory(event.target.value as IncomeCategory)}>{Object.entries(INCOME_CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label className={styles.field}><span>Tahsilat tarihi</span><input type="date" required value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)}/></label>
        </div>
        <label className={styles.field}><span>Kaynak / ödeyen</span><input value={source} onChange={(event) => setSource(event.target.value)} placeholder="Örn. Yeni müşteri, satış platformu"/></label>
        <label className={styles.field}><span>Not <small>İsteğe bağlı</small></span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Bu tahsilatla ilgili kısa bir not ekle…" rows={3}/></label>
      </div>
      <footer className={styles.footer}><button type="button" className={styles.cancel} onClick={onClose}>Vazgeç</button><button type="submit" className={styles.save}>Geliri kaydet</button></footer>
    </form>
  </div>;
};
