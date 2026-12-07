import React, { useEffect, useState } from 'react';
import { Building2, Clock, FileText, Mail, Phone, User, X } from 'lucide-react';
import { Client, CURRENCY_SYMBOLS, CurrencyCode, getInstitutionColor, INSTITUTION_PALETTE } from '../../types/client';
import { ModernSelect } from '../ui/ModernSelect';
import styles from './ClientModal.module.css';

interface ClientModalProps {
  client?: Client | null;
  onClose: () => void;
  onSave: (data: Omit<Client, 'id' | 'created_at' | 'records'>) => void;
}

export const ClientModal: React.FC<ClientModalProps> = ({ client, onClose, onSave }) => {
  const initialModel: 'retainer' | 'variable' | 'hourly' =
    client?.billing_model ||
    (client?.hourly_rate ? 'hourly' : client?.is_variable_fee ? 'variable' : 'retainer');

  const [name, setName] = useState(client?.name || '');
  const [billingModel, setBillingModel] = useState<'retainer' | 'variable' | 'hourly'>(initialModel);
  const [monthlyRetainer, setMonthlyRetainer] = useState(
    client?.monthly_retainer ? String(client.monthly_retainer) : ''
  );
  const [hourlyRate, setHourlyRate] = useState(
    client?.hourly_rate ? String(client.hourly_rate) : ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(client?.currency || 'TRY');
  const [startDay, setStartDay] = useState(String(client?.billing_start_day ?? 1));
  const [endDay, setEndDay] = useState(String(client?.billing_end_day ?? 10));
  const [contactPerson, setContactPerson] = useState(client?.contact_person || '');
  const [phone, setPhone] = useState(client?.phone || '');
  const [email, setEmail] = useState(client?.email || '');
  const [status, setStatus] = useState<Client['status']>(client?.status || 'active');
  const [color, setColor] = useState<string>(client?.color || '');
  const [notes, setNotes] = useState(client?.notes || '');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Lütfen kurum veya müşteri adını girin.');
      return;
    }

    const parsedRetainer = parseFloat(monthlyRetainer || '0');
    const parsedHourly = parseFloat(hourlyRate || '0');

    if (billingModel === 'retainer' && (!Number.isFinite(parsedRetainer) || parsedRetainer <= 0)) {
      setError('Sabit retainer modeli için geçerli bir aylık tutar girin.');
      return;
    }
    if (billingModel === 'hourly' && (!Number.isFinite(parsedHourly) || parsedHourly <= 0)) {
      setError('Saatlik ücret modeli için geçerli bir saatlik tarife girin.');
      return;
    }

    const sDay = Math.min(31, Math.max(1, parseInt(startDay, 10) || 1));
    const eDay = Math.min(31, Math.max(sDay, parseInt(endDay, 10) || sDay));

    onSave({
      name: trimmedName,
      contact_person: contactPerson.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      monthly_retainer: billingModel === 'retainer' ? parsedRetainer : 0,
      is_variable_fee: billingModel !== 'retainer',
      billing_model: billingModel,
      hourly_rate: billingModel === 'hourly' ? parsedHourly : parsedHourly > 0 ? parsedHourly : null,
      fee_tracking_started_at: client?.fee_tracking_started_at,
      currency,
      billing_start_day: sDay,
      billing_end_day: eDay,
      status,
      color: color || null,
      notes: notes.trim() || null,
    });
  };

  return (
    <div
      className={styles.overlay}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal} role="dialog" aria-modal="true" aria-label={client ? 'Kurumu Düzenle' : 'Yeni Kurum Ekle'}>
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <Building2 size={20} className={styles.headerIcon} />
            <h2>{client ? 'Kurum Bilgilerini Düzenle' : 'Yeni Kurum / Müşteri Ekle'}</h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          {error && <div className={styles.errorBanner}>{error}</div>}

          <div className={styles.formGroup}>
            <label>
              Kurum / Müşteri Adı <span className={styles.required}>*</span>
            </label>
            <div className={styles.inputWrapper}>
              <Building2 size={16} className={styles.fieldIcon} />
              <input
                type="text"
                placeholder="Örn: Acme Yazılım A.Ş."
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                autoFocus
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Ücretlendirme Modeli</label>
            <div className={styles.modelSegment}>
              <button
                type="button"
                className={`${styles.modelBtn} ${billingModel === 'retainer' ? styles.modelBtnActive : ''}`}
                onClick={() => setBillingModel('retainer')}
              >
                <strong>Sabit Aylık</strong>
                <small>Düzenli aylık retainer bedeli</small>
              </button>
              <button
                type="button"
                className={`${styles.modelBtn} ${billingModel === 'hourly' ? styles.modelBtnActive : ''}`}
                onClick={() => setBillingModel('hourly')}
              >
                <strong>Saatlik Efor</strong>
                <small>Odak seanslarından faturala</small>
              </button>
              <button
                type="button"
                className={`${styles.modelBtn} ${billingModel === 'variable' ? styles.modelBtnActive : ''}`}
                onClick={() => setBillingModel('variable')}
              >
                <strong>Değişken / Proje</strong>
                <small>Aylık tutar sonradan girilir</small>
              </button>
            </div>
          </div>

          <div className={styles.formRow}>
            {billingModel === 'hourly' ? (
              <div className={styles.formGroup} style={{ flex: 2 }}>
                <label>
                  Saatlik Çalışma Ücreti <span className={styles.required}>*</span>
                </label>
                <div className={styles.inputWrapper}>
                  <span className={styles.currencyPrefix}>{CURRENCY_SYMBOLS[currency]}</span>
                  <input
                    type="number"
                    placeholder="1500"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    min="0"
                    step="any"
                  />
                </div>
              </div>
            ) : (
              <div className={styles.formGroup} style={{ flex: 2 }}>
                <label>
                  Aylık Retainer / Ücret{' '}
                  {billingModel === 'retainer' && <span className={styles.required}>*</span>}
                </label>
                <div className={styles.inputWrapper}>
                  <span className={styles.currencyPrefix}>{CURRENCY_SYMBOLS[currency]}</span>
                  <input
                    type="number"
                    placeholder={billingModel === 'variable' ? 'Değişken' : '30000'}
                    value={monthlyRetainer}
                    onChange={(e) => setMonthlyRetainer(e.target.value)}
                    disabled={billingModel !== 'retainer'}
                    min="0"
                    step="any"
                  />
                </div>
              </div>
            )}

            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label>Para Birimi</label>
              <ModernSelect
                fullWidth
                ariaLabel="Para Birimi"
                value={currency}
                onChange={(val) => setCurrency(val as CurrencyCode)}
                options={[
                  { value: 'TRY', label: 'TRY (₺)' },
                  { value: 'USD', label: 'USD ($)' },
                  { value: 'EUR', label: 'EUR (€)' },
                  { value: 'GBP', label: 'GBP (£)' },
                ]}
              />
            </div>
          </div>

          {billingModel !== 'hourly' && (
            <div className={styles.formGroup}>
              <label>
                Ek Saatlik Ücret <span className={styles.hint}>(Opsiyonel — odak saati aktarımı için)</span>
              </label>
              <div className={styles.inputWrapper}>
                <Clock size={16} className={styles.fieldIcon} />
                <input
                  type="number"
                  placeholder="Örn: 1250"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  min="0"
                  step="any"
                />
              </div>
            </div>
          )}

          <div className={styles.formGroup}>
            <label>
              Ödeme Gün Aralığı{' '}
              <span className={styles.hint}>(Her ay bu günler arasında tahsil edilir)</span>
            </label>
            <div className={styles.dayRangeRow}>
              <div className={styles.dayInputWrapper}>
                <span>Her ayın</span>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={startDay}
                  onChange={(e) => setStartDay(e.target.value)}
                  className={styles.dayInput}
                />
                <span>. günü ile</span>
              </div>
              <div className={styles.dayInputWrapper}>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={endDay}
                  onChange={(e) => setEndDay(e.target.value)}
                  className={styles.dayInput}
                />
                <span>. günü arası</span>
              </div>
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formGroup}>
              <label>Yetkili Kişi</label>
              <div className={styles.inputWrapper}>
                <User size={16} className={styles.fieldIcon} />
                <input
                  type="text"
                  placeholder="İsim Soyisim"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.formGroup}>
              <label>Telefon</label>
              <div className={styles.inputWrapper}>
                <Phone size={16} className={styles.fieldIcon} />
                <input
                  type="text"
                  placeholder="+90 5xx xxx xx xx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formGroup} style={{ flex: 2 }}>
              <label>E-posta</label>
              <div className={styles.inputWrapper}>
                <Mail size={16} className={styles.fieldIcon} />
                <input
                  type="email"
                  placeholder="iletisim@kurum.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label>Çalışma Durumu</label>
              <ModernSelect
                fullWidth
                ariaLabel="Çalışma Durumu"
                value={status}
                onChange={(val) => setStatus(val as Client['status'])}
                options={[
                  { value: 'active', label: 'Aktif' },
                  { value: 'paused', label: 'Durduruldu' },
                  { value: 'archived', label: 'Arşivlendi' },
                ]}
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Kurum Kart Rengi (Gradient)</label>
            <div className={styles.colorPickerRow}>
              <div className={styles.colorSwatches}>
                {INSTITUTION_PALETTE.map((swatch) => {
                  const active = (color || getInstitutionColor(client?.id || name || 'dali')) === swatch;
                  return (
                    <button
                      key={swatch}
                      type="button"
                      className={`${styles.colorSwatch} ${active ? styles.colorSwatchActive : ''}`}
                      style={{
                        background: `linear-gradient(145deg, color-mix(in srgb, ${swatch} 91%, white), color-mix(in srgb, ${swatch} 75%, #182536))`,
                      }}
                      onClick={() => setColor(swatch)}
                      aria-label={`Renk ${swatch}`}
                      title={swatch}
                    />
                  );
                })}
              </div>
              <label className={styles.customColorLabel} title="Özel renk seç">
                <input
                  type="color"
                  value={color || getInstitutionColor(client?.id || name || 'dali')}
                  onChange={(e) => setColor(e.target.value)}
                  className={styles.customColorInput}
                  aria-label="Özel kurum rengi"
                />
                <span>Özel</span>
              </label>
              {color && (
                <button
                  type="button"
                  className={styles.resetColorBtn}
                  onClick={() => setColor('')}
                >
                  Otomatik
                </button>
              )}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Hizmet kapsamı ve kurum notları</label>
            <div className={styles.inputWrapper}>
              <FileText size={16} className={styles.fieldIconTop} />
              <textarea
                placeholder="Örn: Ürün tasarımı, teknik danışmanlık, aylık bakım sözleşmesi..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className={styles.textarea}
              />
            </div>
          </div>

          <div className={styles.footer}>
            <button type="button" className={styles.cancelBtn} onClick={onClose}>
              Vazgeç
            </button>
            <button type="submit" className={styles.submitBtn}>
              {client ? 'Değişiklikleri Kaydet' : 'Kurumu Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
