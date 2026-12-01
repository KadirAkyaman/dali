import React, { useState } from 'react';
import { Briefcase, CalendarCheck2, Check, Layers, Sparkles } from 'lucide-react';
import {
  AppSettings,
  DEFAULT_ENABLED_MODULES,
  EnabledModules,
  OptionalModuleKey,
} from '../../types/settings';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import styles from './OnboardingModal.module.css';

interface OnboardingModalProps {
  isOpen: boolean;
  initialSettings: AppSettings;
  onComplete: (updates: Partial<AppSettings>) => Promise<void>;
  onSkip: () => Promise<void>;
}

type PresetId = 'personal' | 'freelancer' | 'full';

const MODULE_LABELS: Record<OptionalModuleKey, string> = {
  backlog: 'Bekleme Havuzu',
  weekly: 'Haftalık Plan',
  projects: 'Projeler',
  clients: 'Finans',
  institutions: 'Kurumlar',
  institution_content: 'Kurum İçerikleri',
  focus: 'Odak Zamanlayıcı',
  habits: 'Alışkanlıklar',
  notes: 'Notlar',
  routines: 'Tekrarlananlar',
  special_days: 'Özel Günler',
  media: 'Medya İndirici',
  clipboard: 'Pano Geçmişi',
  captures: 'Ekran Yakalamaları',
  pdf_tools: 'PDF Stüdyo',
  image_tools: 'Görsel Dönüştürücü',
  time_tracker: 'Süre Günlüğü',
  analytics: 'İstatistikler',
};

const PRESET_MODULES: Record<PresetId, EnabledModules> = {
  personal: {
    backlog: true,
    weekly: true,
    projects: false,
    clients: false,
    institutions: false,
    institution_content: false,
    focus: true,
    habits: true,
    notes: true,
    routines: true,
    special_days: true,
    media: true,
    clipboard: true,
    captures: true,
    pdf_tools: true,
    image_tools: true,
    time_tracker: true,
    analytics: true,
  },
  freelancer: {
    backlog: true,
    weekly: true,
    projects: true,
    clients: true,
    institutions: true,
    institution_content: true,
    focus: true,
    habits: false,
    notes: true,
    routines: false,
    special_days: true,
    media: true,
    clipboard: true,
    captures: true,
    pdf_tools: true,
    image_tools: true,
    time_tracker: true,
    analytics: true,
  },
  full: { ...DEFAULT_ENABLED_MODULES },
};

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  initialSettings,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [preset, setPreset] = useState<PresetId>('full');
  const [modules, setModules] = useState<EnabledModules>({
    ...DEFAULT_ENABLED_MODULES,
    ...(initialSettings.enabled_modules || {}),
  });
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(initialSettings.week_starts_on ?? 1);
  const [timeFormat, setTimeFormat] = useState<'24h' | '12h'>(initialSettings.time_format ?? '24h');
  const [autoRollover, setAutoRollover] = useState<boolean>(
    initialSettings.auto_rollover_enabled ?? true
  );
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setPreset('full');
    setModules({
      ...DEFAULT_ENABLED_MODULES,
      ...(initialSettings.enabled_modules || {}),
    });
    setWeekStartsOn(initialSettings.week_starts_on ?? 1);
    setTimeFormat(initialSettings.time_format ?? '24h');
    setAutoRollover(initialSettings.auto_rollover_enabled ?? true);
  }, [isOpen, initialSettings]);

  const handleSelectPreset = (nextPreset: PresetId) => {
    setPreset(nextPreset);
    setModules({ ...PRESET_MODULES[nextPreset] });
  };

  const toggleModule = (key: OptionalModuleKey) => {
    setModules((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onComplete({
        enabled_modules: modules,
        week_starts_on: weekStartsOn,
        time_format: timeFormat,
        auto_rollover_enabled: autoRollover,
        onboarding_completed: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const footer = (
    <div className={styles.footerRow}>
      <Button type="button" variant="ghost" size="sm" onClick={onSkip} disabled={saving}>
        Şimdilik Geç
      </Button>

      <div className={styles.footerActions}>
        {step > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            disabled={saving}
          >
            Geri
          </Button>
        )}

        {step < 3 ? (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
          >
            Devam Et
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleFinish}
            disabled={saving}
            icon={<Sparkles size={14} />}
          >
            {saving ? 'Kaydediliyor...' : "Dali'yi Başlat"}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onSkip}
      title="Dali'ye Hoş Geldin"
      subtitle="Çalışma alanını birkaç saniyede çalışma düzenine göre uyarla."
      size="lg"
      footer={footer}
    >
      <div className={styles.content}>
        <div className={styles.stepHeader}>
          <div className={styles.stepPills}>
            {[1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`${styles.stepDot} ${step === idx ? styles.stepDotActive : ''}`}
              />
            ))}
          </div>
          <span className={styles.stepCounter}>{step} / 3</span>
        </div>

        {step === 1 && (
          <div className={styles.presetGrid}>
            <button
              type="button"
              className={`${styles.presetCard} ${preset === 'personal' ? styles.presetCardActive : ''}`}
              onClick={() => handleSelectPreset('personal')}
            >
              <span className={styles.presetIcon}>
                <CalendarCheck2 size={17} />
              </span>
              <span className={styles.presetTitle}>Kişisel Planlama</span>
              <span className={styles.presetDesc}>
                Günlük akış, haftalık plan, odak ve alışkanlık takibi için sade kurulum.
              </span>
            </button>

            <button
              type="button"
              className={`${styles.presetCard} ${preset === 'freelancer' ? styles.presetCardActive : ''}`}
              onClick={() => handleSelectPreset('freelancer')}
            >
              <span className={styles.presetIcon}>
                <Briefcase size={17} />
              </span>
              <span className={styles.presetTitle}>Freelancer & Finans</span>
              <span className={styles.presetDesc}>
                Müşteriler, gelir-gider nakit akışı, projeler ve faturalanabilir odak süresi.
              </span>
            </button>

            <button
              type="button"
              className={`${styles.presetCard} ${preset === 'full' ? styles.presetCardActive : ''}`}
              onClick={() => handleSelectPreset('full')}
            >
              <span className={styles.presetIcon}>
                <Layers size={17} />
              </span>
              <span className={styles.presetTitle}>Tam Çalışma Alanı</span>
              <span className={styles.presetDesc}>
                Planlama, finans, notlar ve çapraz analitiklerin tamamı aktif.
              </span>
            </button>
          </div>
        )}

        {step === 2 && (
          <div className={styles.prefList}>
            <div className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>Haftanın Başlangıcı</span>
                <span className={styles.prefHint}>Takvim ve haftalık plan düzeni.</span>
              </div>
              <SegmentedControl
                ariaLabel="Haftanın başlangıcı"
                value={String(weekStartsOn)}
                onChange={(val) => setWeekStartsOn(val === '0' ? 0 : 1)}
                options={[
                  { value: '1', label: 'Pazartesi' },
                  { value: '0', label: 'Pazar' },
                ]}
              />
            </div>

            <div className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>Saat Gösterimi</span>
                <span className={styles.prefHint}>Zaman çizelgesi ve hatırlatıcı biçimi.</span>
              </div>
              <SegmentedControl
                ariaLabel="Saat gösterimi"
                value={timeFormat}
                onChange={(val) => setTimeFormat(val === '12h' ? '12h' : '24h')}
                options={[
                  { value: '24h', label: '24 Saat' },
                  { value: '12h', label: '12 Saat' },
                ]}
              />
            </div>

            <div className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>Otomatik Görev Aktarımı</span>
                <span className={styles.prefHint}>Bitmeyen açık görevleri yeni güne taşır.</span>
              </div>
              <SegmentedControl
                ariaLabel="Otomatik aktarım"
                value={autoRollover ? 'on' : 'off'}
                onChange={(val) => setAutoRollover(val === 'on')}
                options={[
                  { value: 'on', label: 'Açık' },
                  { value: 'off', label: 'Kapalı' },
                ]}
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className={styles.prefList}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>Kenar Çubuğu Modülleri</span>
              <span className={styles.prefHint}>
                Kapalı modüller yalnızca gizlenir; verilerin hiçbir zaman silinmez. Ayarlardan istediğin an açabilirsin.
              </span>
            </div>

            <div className={styles.moduleGrid}>
              {(Object.keys(MODULE_LABELS) as OptionalModuleKey[]).map((key) => {
                const active = modules[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={`${styles.moduleChip} ${active ? styles.moduleChipActive : ''}`}
                    onClick={() => toggleModule(key)}
                    aria-pressed={active}
                  >
                    <span>{MODULE_LABELS[key]}</span>
                    {active && <Check size={14} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
