import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Edit2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  Client,
  CURRENCY_SYMBOLS,
  MONTH_NAMES_TR,
  PaymentInstallment,
} from '../../types/client';
import { FocusSession } from '../../types/focus';
import { computeBillableHoursAmount } from '../../domain/finance/financeService';
import { useDialog } from '../../app/providers/DialogProvider';
import styles from './PaymentRecordModal.module.css';
import { ModernSelect } from '../ui/ModernSelect';

interface PaymentRecordModalProps {
  client: Client;
  yearMonth: string; // e.g. "2026-11"
  todayStr: string;
  focusSessions?: FocusSession[];
  onClose: () => void;
  onAddPayment: (amount: number, paidDate: string, note: string, method: string) => void;
  onMarkFullPaid: () => void;
  onResetPayment: () => void;
  onToggleInvoice: (invoiceNumber?: string) => void;
  onSaveMonthNotes?: (notes: string) => void;
  onSetMonthCollectionIncomplete?: (incomplete: boolean, remainingAmount?: number) => void;
  onUpdateInstallment?: (
    installmentId: string,
    updates: Partial<Pick<PaymentInstallment, 'amount' | 'paid_date' | 'note' | 'method'>>
  ) => void;
  onDeleteInstallment?: (installmentId: string) => void;
  onImportBillableHours?: (amount: number, sessionIds: string[]) => void;
}

export const PaymentRecordModal: React.FC<PaymentRecordModalProps> = ({
  client,
  yearMonth,
  todayStr,
  focusSessions = [],
  onClose,
  onAddPayment,
  onMarkFullPaid,
  onResetPayment,
  onToggleInvoice,
  onSaveMonthNotes,
  onSetMonthCollectionIncomplete,
  onUpdateInstallment,
  onDeleteInstallment,
  onImportBillableHours,
}) => {
  const { confirm } = useDialog();
  const [yearStr, monthStr] = yearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const monthIdx = parseInt(monthStr, 10) - 1;
  const monthName = `${MONTH_NAMES_TR[monthIdx]} ${year}`;
  const currencySymbol = CURRENCY_SYMBOLS[client.currency] || '₺';

  const record = client.records[yearMonth] || {
    month: monthIdx + 1,
    year,
    target_amount: client.is_variable_fee ? 0 : client.monthly_retainer,
    installments: [],
    status: 'pending',
    is_invoiced: false,
  };

  const totalPaid = record.installments.reduce((sum, i) => sum + i.amount, 0);
  const effectiveTarget = record.target_amount > 0 ? record.target_amount : totalPaid;
  const remaining = client.is_variable_fee
    ? record.is_collection_incomplete
      ? Math.max(0, record.remaining_amount ?? Math.max(0, effectiveTarget - totalPaid))
      : Math.max(0, record.target_amount - totalPaid)
    : Math.max(0, record.target_amount - totalPaid);

  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : '');
  const [paidDate, setPaidDate] = useState(todayStr);
  const [method, setMethod] = useState('Havale/EFT');
  const [note, setNote] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState(record.invoice_number || '');
  const [monthNotes, setMonthNotes] = useState(record.custom_notes || '');
  const [notesSaved, setNotesSaved] = useState(false);
  const [collectionIncomplete, setCollectionIncomplete] = useState(
    Boolean(record.is_collection_incomplete)
  );
  const [outstandingInput, setOutstandingInput] = useState(
    record.remaining_amount ? String(record.remaining_amount) : ''
  );
  const [collectionError, setCollectionError] = useState('');

  // Taksit satır içi düzenleme durumu
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editMethod, setEditMethod] = useState('Havale/EFT');
  const [editNote, setEditNote] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const unbilledBillable = useMemo(() => {
    const rate = client.hourly_rate || 0;
    if (!rate || rate <= 0) return null;
    const result = computeBillableHoursAmount(focusSessions, client.id, rate, yearMonth);
    return result.sessionIds.length > 0 ? result : null;
  }, [focusSessions, client.id, client.hourly_rate, yearMonth]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (!val || val <= 0) return;
    onAddPayment(val, paidDate, note, method);
    setAmount('');
    setNote('');
  };

  const handleSaveNotes = () => {
    onSaveMonthNotes?.(monthNotes);
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 1600);
  };

  const handleSaveCollectionStatus = (incomplete: boolean) => {
    const parsedRemaining = parseFloat(outstandingInput || '0');
    if (incomplete && (!parsedRemaining || parsedRemaining <= 0)) {
      setCollectionError('Lütfen kalan alacak tutarını girin.');
      return;
    }
    setCollectionError('');
    onSetMonthCollectionIncomplete?.(incomplete, incomplete ? parsedRemaining : 0);
  };

  const startEditingInstallment = (inst: PaymentInstallment) => {
    setEditingInstId(inst.id);
    setEditAmount(String(inst.amount));
    setEditDate(inst.paid_date);
    setEditMethod(inst.method || 'Havale/EFT');
    setEditNote(inst.note || '');
  };

  const saveEditedInstallment = (installmentId: string) => {
    const parsed = parseFloat(editAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdateInstallment?.(installmentId, {
      amount: parsed,
      paid_date: editDate || todayStr,
      method: editMethod,
      note: editNote.trim() || null,
    });
    setEditingInstId(null);
  };

  const handleDeleteInstallment = async (inst: PaymentInstallment) => {
    const ok = await confirm({
      title: 'Taksit Kaydını Sil',
      message: `${inst.amount.toLocaleString('tr-TR')} ${currencySymbol} tutarındaki ödeme kaydını silmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (ok) {
      onDeleteInstallment?.(inst.id);
    }
  };

  const handleResetAll = async () => {
    const ok = await confirm({
      title: 'Ay Tahsilatını Sıfırla',
      message: 'Bu aya ait tüm taksit kayıtları temizlenecektir. Emin misiniz?',
      confirmLabel: 'Sıfırla',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (ok) onResetPayment();
  };

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal} role="dialog" aria-modal="true" aria-label={`${client.name} - ${monthName}`}>
        <div className={styles.header}>
          <div>
            <span className={styles.clientTag}>{client.name}</span>
            <h2 className={styles.title}>{monthName} Tahsilat Detayı</h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </div>

        <div className={styles.summaryCard}>
          <div className={styles.summaryCol}>
            <span className={styles.summaryLabel}>Hedef Tutar</span>
            <span className={styles.summaryValue}>
              {record.target_amount > 0
                ? `${record.target_amount.toLocaleString('tr-TR')} ${currencySymbol}`
                : 'Değişken'}
            </span>
          </div>
          <div className={styles.summaryCol}>
            <span className={styles.summaryLabel}>Tahsil Edilen</span>
            <span className={styles.summaryValueSuccess}>
              {totalPaid.toLocaleString('tr-TR')} {currencySymbol}
            </span>
          </div>
          <div className={styles.summaryCol}>
            <span className={styles.summaryLabel}>Kalan Bakiye</span>
            <span className={remaining > 0 ? styles.summaryValueDanger : styles.summaryValueSuccess}>
              {remaining.toLocaleString('tr-TR')} {currencySymbol}
            </span>
          </div>
        </div>

        {unbilledBillable && onImportBillableHours && (
          <div className={styles.billableBanner}>
            <div className={styles.billableCopy}>
              <strong>Faturalanmamış Odak Çalışması Mevcut</strong>
              <span>
                {unbilledBillable.unbilledHours} saat ({unbilledBillable.unbilledMinutes} dk) ·{' '}
                {unbilledBillable.amount.toLocaleString('tr-TR')} {currencySymbol}
              </span>
            </div>
            <button
              type="button"
              className={styles.billableBtn}
              onClick={() =>
                onImportBillableHours(unbilledBillable.amount, unbilledBillable.sessionIds)
              }
            >
              <Clock size={14} /> Odak Seanslarından Saat Aktar
            </button>
          </div>
        )}

        <div className={styles.quickActionsRow}>
          {remaining > 0 ? (
            <button type="button" className={styles.fullPayBtn} onClick={onMarkFullPaid}>
              <CheckCircle2 size={16} />
              Kalan Bakiyeyi Tam Tahsil Et ({remaining.toLocaleString('tr-TR')} {currencySymbol})
            </button>
          ) : record.target_amount > 0 ? (
            <div className={styles.allPaidBanner}>
              <CheckCircle2 size={16} />
              Bu dönemin tahsilatı tamamlandı
            </div>
          ) : null}
        </div>

        {client.is_variable_fee && onSetMonthCollectionIncomplete && (
          <div className={styles.variableCollectionSection}>
            <label className={styles.variableCollectionToggle}>
              <input
                type="checkbox"
                checked={collectionIncomplete}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setCollectionIncomplete(checked);
                  if (!checked) handleSaveCollectionStatus(false);
                }}
              />
              <span>
                <strong>Tahsilat tam değil (eksik ödeme bekliyor)</strong>
                <small>
                  Bu ayın ödemesinin tamamlanmadığını belirtir ve ana sayfada kalan tutarla uyarır.
                </small>
              </span>
            </label>
            {collectionIncomplete && (
              <div className={styles.outstandingEditor}>
                <label>
                  Kalan alacak ({currencySymbol})
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={outstandingInput}
                    onChange={(event) => {
                      setOutstandingInput(event.target.value);
                      setCollectionError('');
                    }}
                    placeholder="Örn: 5000"
                  />
                </label>
                <button type="button" onClick={() => handleSaveCollectionStatus(true)}>
                  Uyarıyı kaydet
                </button>
                <button
                  type="button"
                  className={styles.settledButton}
                  onClick={() => {
                    setCollectionIncomplete(false);
                    setOutstandingInput('');
                    handleSaveCollectionStatus(false);
                  }}
                >
                  Tamamlandı
                </button>
              </div>
            )}
            {collectionError && <span className={styles.collectionError}>{collectionError}</span>}
          </div>
        )}

        <form onSubmit={handleAdd} className={styles.installmentForm}>
          <div className={styles.formSectionTitle}>
            <Plus size={15} />
            <span>Yeni Ödeme / Parçalı Taksit Ekle</span>
          </div>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label>Tutar ({currencySymbol})</label>
              <input
                type="number"
                placeholder="Örn: 15000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="1"
                step="any"
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label>Tarih</label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label>Ödeme Yöntemi</label>
              <ModernSelect
                fullWidth
                ariaLabel="Ödeme Yöntemi"
                value={method}
                onChange={setMethod}
                options={[
                  { value: 'Havale/EFT', label: 'Havale / EFT' },
                  { value: 'Kredi Kartı', label: 'Kredi Kartı' },
                  { value: 'Nakit', label: 'Nakit' },
                  { value: 'Wise / Payoneer', label: 'Wise / Payoneer' },
                  { value: 'Kripto', label: 'Kripto' },
                ]}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label>Not / Açıklama</label>
            <input
              type="text"
              placeholder="Örn: 1. taksit ödemesi, kapora vb."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={styles.input}
            />
          </div>

          <button type="submit" className={styles.addInstallmentBtn} disabled={!amount}>
            <CreditCard size={15} />
            Ödemeyi Kaydet
          </button>
        </form>

        <div className={styles.historySection}>
          <div className={styles.formSectionTitle}>
            <span>Tahsilat Geçmişi ({record.installments.length})</span>
          </div>

          {record.installments.length === 0 ? (
            <div className={styles.emptyInstallments}>Bu ay için henüz tahsilat girilmemiş.</div>
          ) : (
            <div className={styles.installmentsList}>
              {record.installments.map((inst) => (
                <div key={inst.id} className={styles.installmentItem}>
                  {editingInstId === inst.id ? (
                    <div className={styles.instEditForm}>
                      <div className={styles.instEditGrid}>
                        <input
                          type="number"
                          step="any"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className={styles.input}
                          placeholder="Tutar"
                        />
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className={styles.input}
                        />
                        <ModernSelect
                          size="sm"
                          fullWidth
                          ariaLabel="Ödeme yöntemi"
                          value={editMethod}
                          onChange={setEditMethod}
                          options={[
                            { value: 'Havale/EFT', label: 'Havale / EFT' },
                            { value: 'Kredi Kartı', label: 'Kredi Kartı' },
                            { value: 'Nakit', label: 'Nakit' },
                            { value: 'Wise / Payoneer', label: 'Wise / Payoneer' },
                            { value: 'Kripto', label: 'Kripto' },
                          ]}
                        />
                      </div>
                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className={styles.input}
                        placeholder="Not / Açıklama"
                      />
                      <div className={styles.instEditActions}>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => setEditingInstId(null)}
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtnPrimary}
                          onClick={() => saveEditedInstallment(inst.id)}
                        >
                          Kaydet
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className={styles.instLeft}>
                        <span className={styles.instAmount}>
                          +{inst.amount.toLocaleString('tr-TR')} {currencySymbol}
                        </span>
                        <span className={styles.instMeta}>
                          {inst.paid_date} · {inst.method || 'Havale/EFT'}
                        </span>
                        {inst.note && <span className={styles.instNote}>&ldquo;{inst.note}&rdquo;</span>}
                      </div>

                      {(onUpdateInstallment || onDeleteInstallment) && (
                        <div className={styles.instActions}>
                          {onUpdateInstallment && (
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title="Taksiti düzenle"
                              onClick={() => startEditingInstallment(inst)}
                            >
                              <Edit2 size={13} />
                            </button>
                          )}
                          {onDeleteInstallment && (
                            <button
                              type="button"
                              className={styles.iconBtnDanger}
                              title="Taksiti sil"
                              onClick={() => handleDeleteInstallment(inst)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.monthNotesSection}>
          <label>Bu ay ile ilgili özel notlar</label>
          <textarea
            value={monthNotes}
            onChange={(event) => setMonthNotes(event.target.value)}
            rows={2}
            placeholder="Kurumla ilgili not, teslim durumu veya ek fatura bilgisi..."
          />
          <button type="button" onClick={handleSaveNotes}>
            {notesSaved ? 'Kaydedildi' : 'Notu kaydet'}
          </button>
        </div>

        <div className={styles.footerRow}>
          <div className={styles.invoiceRow}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={!!record.is_invoiced}
                onChange={() => onToggleInvoice(invoiceNumber)}
              />
              <span>Fatura Kesildi</span>
            </label>
            <input
              type="text"
              placeholder="Fatura No"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className={styles.invoiceInput}
            />
          </div>

          {record.installments.length > 0 && (
            <button type="button" className={styles.resetBtn} onClick={handleResetAll}>
              <RotateCcw size={14} />
              Ayı Sıfırla
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
