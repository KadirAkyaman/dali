import React, { useEffect, useState, useRef } from 'react';
import { Download, Upload, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useTasks } from '../../app/providers/TaskProvider';
import { ThemeMode } from '../../types/settings';
import { UpdaterService, UpdateStatus } from '../../services/updaterService';
import { NotificationService } from '../../services/notificationService';
import { useDialog } from '../../app/providers/DialogProvider';
import styles from './SettingsView.module.css';

export const SettingsView: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { exportData, importData, settings, updateSettings } = useTasks();
  const { alert: showAlert } = useDialog();
  const [notificationPermission, setNotificationPermission] = useState<string>('default');
  const [updateState, setUpdateState] = useState<UpdateStatus>({ status: 'idle' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.10.2';

  const handleCheckUpdate = async () => {
    setUpdateState({ status: 'checking' });
    const res = await UpdaterService.checkForUpdates();
    if (res.error) {
      setUpdateState({ status: 'error', error: res.error });
    } else if (res.available && res.version) {
      setUpdateState({
        status: 'available',
        version: res.version,
        notes: res.notes,
      });
    } else {
      setUpdateState({ status: 'up-to-date' });
    }
  };

  const handleInstallUpdate = async () => {
    setUpdateState((prev) => ({ ...prev, status: 'downloading', progress: 0 }));
    const res = await UpdaterService.downloadAndInstall((progress) => {
      setUpdateState((prev) => ({ ...prev, progress }));
    });
    if (!res.success) {
      setUpdateState((prev) => ({ ...prev, status: 'error', error: res.error }));
    }
  };

  useEffect(() => {
    NotificationService.hasPermission().then((has) => {
      setNotificationPermission(has ? 'granted' : 'default');
    });
  }, []);

  const handleAutoRolloverToggle = async () => {
    await updateSettings({ auto_rollover_enabled: !settings.auto_rollover_enabled });
  };

  const handleNotificationsToggle = async () => {
    if (!settings.notifications_enabled) {
      const granted = await NotificationService.requestPermission();
      setNotificationPermission(granted ? 'granted' : 'denied');
      if (!granted) {
        await showAlert({
          title: 'Bildirim İzni Gerekli',
          message:
            'Windows bildirim izni verilmedi. Windows Ayarları > Sistem > Bildirimler bölümünden Dali için bildirimlere izin verebilirsiniz.',
        });
        return;
      }
      await NotificationService.sendNotification(
        'Dali',
        'Masaüstü bildirimleri başarıyla etkinleştirildi.'
      );
    }

    await updateSettings({ notifications_enabled: !settings.notifications_enabled });
  };

  const handleQuietHoursToggle = async () => {
    await updateSettings({ quiet_hours_enabled: !settings.quiet_hours_enabled });
  };

  const handleExport = async () => {
    const dataStr = await exportData();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dali-yedek-${new Date().toISOString().substring(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (content) {
        await importData(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const THEME_OPTIONS: { id: ThemeMode; label: string; bg: string; accent: string; isDark: boolean }[] = [
    { id: 'dark', label: 'Klasik Koyu', bg: '#171816', accent: '#A69CEB', isDark: true },
    { id: 'oled', label: 'Saf OLED', bg: '#000000', accent: '#818CF8', isDark: true },
    { id: 'midnight', label: 'Gece Mavisi', bg: '#0B0F19', accent: '#38BDF8', isDark: true },
    { id: 'forest', label: 'Zümrüt Ormanı', bg: '#08120C', accent: '#10B981', isDark: true },
    { id: 'amethyst', label: 'Ametist Moru', bg: '#0E0A19', accent: '#C084FC', isDark: true },
    { id: 'espresso', label: 'Sıcak Espresso', bg: '#14100D', accent: '#D97706', isDark: true },
    { id: 'light', label: 'Minimalist Açık', bg: '#F7F7F5', accent: '#8C83D8', isDark: false },
    { id: 'sage', label: 'Adaçayı Yeşili', bg: '#F4F6F4', accent: '#558B6E', isDark: false },
    { id: 'slate', label: 'Nordic Mavi', bg: '#F3F5F7', accent: '#4F7296', isDark: false },
    { id: 'peach', label: 'Şeftali', bg: '#F8F5F3', accent: '#C86D51', isDark: false },
    { id: 'mocha', label: 'Sıcak Kahve', bg: '#F6F4F2', accent: '#876751', isDark: false },
    { id: 'system', label: 'Sistem Tercihi', bg: '#252624', accent: '#A69CEB', isDark: false },
  ];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Ayarlar</h1>
        <span className={styles.subTitle}>
          Kişisel çalışma alanını özelleştir.
        </span>
      </header>

      {/* Görünüm ve Renk Temaları */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Görünüm</h2>
        <div className={styles.labelCol} style={{ marginBottom: 4 }}>
          <span className={styles.label}>Tema Koleksiyonu ({THEME_OPTIONS.length} Tema)</span>
          <span className={styles.description}>
            Gözünü yormayan karanlık OLED, gece mavisi, orman yeşili veya açık çalışma ortamları arasından seçim yap.
          </span>
        </div>

        <div className={styles.themeGrid}>
          {THEME_OPTIONS.map((item) => {
            const isSelected = theme === item.id;
            return (
              <div
                key={item.id}
                className={`${styles.themeCard} ${isSelected ? styles.themeCardActive : ''}`}
                onClick={() => setTheme(item.id)}
                title={`${item.label} (${item.isDark ? 'Karanlık Mod' : 'Açık Mod'})`}
              >
                <div
                  className={styles.themeSwatch}
                  style={{ background: item.bg }}
                >
                  <span
                    className={styles.themeSwatchDot}
                    style={{ backgroundColor: item.accent }}
                  />
                </div>
                <span className={styles.themeLabel}>{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Masaüstü Mini Widget Ayarları */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Masaüstü Mini Widget Ayarları</h2>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Widget Opaklığı (Saydamlık Çubuğu)</span>
            <span className={styles.description}>
              Masaüstünde açıkken widget penceresinin şeffaflık seviyesini ayarlar (%20 - %100).
            </span>
          </div>

          <div className={styles.sliderRow}>
            <input
              type="range"
              min="20"
              max="100"
              value={settings.widget_opacity}
              onChange={async (e) => {
                const val = parseInt(e.target.value, 10);
                await updateSettings({ widget_opacity: val });
                localStorage.setItem('dali_widget_opacity', String(val));
              }}
              className={styles.rangeSlider}
            />
            <span className={styles.sliderBadge}>%{settings.widget_opacity}</span>
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Her Zaman Üstte Kal</span>
            <span className={styles.description}>
              Mini widget diğer çalışma pencerelerinin ve uygulamaların üzerinde sabit kalır.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.widget_always_on_top ? styles.toggleSwitchChecked : ''
            }`}
            onClick={async () => {
              const val = !settings.widget_always_on_top;
              await updateSettings({ widget_always_on_top: val });
              localStorage.setItem('dali_widget_pinned', String(val));
            }}
            aria-label="Her zaman üstte kal ayarını aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Varsayılan Widget Boyutu</span>
            <span className={styles.description}>
              Masaüstü widget açıldığında tercih edilen başlangıç boyutu.
            </span>
          </div>

          <div className={styles.segmentedControl}>
            {(['compact', 'standard', 'large'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                className={`${styles.segmentButton} ${
                  (settings.widget_size || 'standard') === sz ? styles.segmentButtonActive : ''
                }`}
                onClick={() => updateSettings({ widget_size: sz })}
              >
                {sz === 'compact' ? 'Kompakt' : sz === 'standard' ? 'Standart' : 'Geniş'}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Tekrarlanan Rutinleri Göster</span>
            <span className={styles.description}>
              Bugüne ait haftalık rutinleri ve tekrarlanan görevleri widget modunda listeler.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.widget_show_routines ? styles.toggleSwitchChecked : ''
            }`}
            onClick={() => updateSettings({ widget_show_routines: !settings.widget_show_routines })}
            aria-label="Widget'ta rutinleri göster ayarını aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Yalnızca Kalan Görevleri Göster</span>
            <span className={styles.description}>
              Tamamlanan görevleri widget ekranından gizleyerek dikkat dağınıklığını önler.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.widget_only_pending ? styles.toggleSwitchChecked : ''
            }`}
            onClick={() => updateSettings({ widget_only_pending: !settings.widget_only_pending })}
            aria-label="Widget'ta tamamlananları gizle ayarını aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>
      </section>

      {/* Bölgesel & Takvim Tercihleri */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Tarih ve Saat Tercihleri</h2>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Haftanın İlk Günü</span>
            <span className={styles.description}>Takvim ve haftalık plan görünümünün başlangıç günü.</span>
          </div>
          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={`${styles.segmentButton} ${settings.week_starts_on === 1 ? styles.segmentButtonActive : ''}`}
              onClick={() => updateSettings({ week_starts_on: 1 })}
            >
              Pazartesi
            </button>
            <button
              type="button"
              className={`${styles.segmentButton} ${settings.week_starts_on === 0 ? styles.segmentButtonActive : ''}`}
              onClick={() => updateSettings({ week_starts_on: 0 })}
            >
              Pazar
            </button>
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Saat Biçimi</span>
            <span className={styles.description}>Görev ve zaman çizelgesi saatlerinin gösterim formatı.</span>
          </div>
          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={`${styles.segmentButton} ${settings.time_format === '24h' ? styles.segmentButtonActive : ''}`}
              onClick={() => updateSettings({ time_format: '24h' })}
            >
              24 Saat
            </button>
            <button
              type="button"
              className={`${styles.segmentButton} ${settings.time_format === '12h' ? styles.segmentButtonActive : ''}`}
              onClick={() => updateSettings({ time_format: '12h' })}
            >
              12 Saat (AM/PM)
            </button>
          </div>
        </div>
      </section>

      {/* Görev Aktarımı */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Görev Aktarımı</h2>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Otomatik Aktarım</span>
            <span className={styles.description}>
              Gününde tamamlanmayan görevleri ertesi güne otomatik olarak taşır.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.auto_rollover_enabled ? styles.toggleSwitchChecked : ''
            }`}
            onClick={handleAutoRolloverToggle}
            aria-label="Otomatik aktarımı aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Aktarım Saati</span>
            <span className={styles.description}>
              Yeni günde otomatik aktarım kontrolünün başlayacağı yerel saat.
            </span>
          </div>
          <input
            type="time"
            aria-label="Aktarım saati"
            value={settings.rollover_time}
            onChange={(e) => updateSettings({ rollover_time: e.target.value || '00:00' })}
            className={styles.timeInput}
          />
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Tamamlananları Alta Taşı</span>
            <span className={styles.description}>
              Günlük akışta biten görevleri otomatik olarak listenin altında gruplar.
            </span>
          </div>
          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.move_completed_to_bottom ? styles.toggleSwitchChecked : ''
            }`}
            onClick={() => updateSettings({ move_completed_to_bottom: !settings.move_completed_to_bottom })}
            aria-label="Tamamlananları alta taşı ayarını aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>
      </section>

      {/* Hatırlatıcılar ve Bildirimler (Faz 2) */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Hatırlatıcılar ve Bildirimler</h2>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Masaüstü Bildirimleri</span>
            <span className={styles.description}>
              {notificationPermission === 'denied'
                ? 'Windows bildirim izni kapalı. Açmak için tıklayabilirsiniz.'
                : 'Saatli görevler için zamanında masaüstü bildirimi al.'}
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.notifications_enabled ? styles.toggleSwitchChecked : ''
            }`}
            onClick={handleNotificationsToggle}
            aria-label="Bildirimleri aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Sessiz Saatler</span>
            <span className={styles.description}>
              Seçili saat aralığında bildirim sesleri ve uyarılar iletilmez.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.quiet_hours_enabled ? styles.toggleSwitchChecked : ''
            }`}
            onClick={handleQuietHoursToggle}
            aria-label="Sessiz saatleri aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        {settings.quiet_hours_enabled && (
          <div className={styles.row}>
            <div className={styles.labelCol}>
              <span className={styles.label}>Sessiz Saat Aralığı</span>
              <span className={styles.description}>Başlangıç ve bitiş saatini özelleştirin.</span>
            </div>
            <div className={styles.timeRangeGroup}>
              <input
                type="time"
                aria-label="Sessiz saat başlangıcı"
                value={settings.quiet_hours_start}
                onChange={(e) => updateSettings({ quiet_hours_start: e.target.value })}
                className={styles.timeInput}
              />
              <span>—</span>
              <input
                type="time"
                aria-label="Sessiz saat bitişi"
                value={settings.quiet_hours_end}
                onChange={(e) => updateSettings({ quiet_hours_end: e.target.value })}
                className={styles.timeInput}
              />
            </div>
          </div>
        )}
      </section>

      {/* Masaüstü ve Sistem Entegrasyonu (Faz 3) */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Masaüstü ve Windows Entegrasyonu</h2>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Windows ile Birlikte Başlat</span>
            <span className={styles.description}>
              Bilgisayar açıldığında Dali arka planda hazır bekler.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.launch_on_startup ? styles.toggleSwitchChecked : ''
            }`}
            onClick={() => updateSettings({ launch_on_startup: !settings.launch_on_startup })}
            aria-label="Windows başlangıcında başlatmayı aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>
      </section>

      {/* Veri Yönetimi & Yedekleme (Faz 2) */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Veri Yönetimi</h2>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Yedekleme ve Geri Yükleme</span>
            <span className={styles.description}>
              Tüm plan ve görev geçmişini JSON dosyası olarak indir veya geri yükle.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className={styles.actionButtonOutline}
              onClick={handleExport}
              title="Yedeği JSON olarak dışa aktar"
            >
              <Download size={14} />
              <span>Dışa Aktar</span>
            </button>
            <button
              type="button"
              className={styles.actionButtonOutline}
              onClick={() => fileInputRef.current?.click()}
              title="JSON yedeğinden geri yükle"
            >
              <Upload size={14} />
              <span>İçe Aktar</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>
        </div>
      </section>

      {/* Hakkında & Otomatik Güncelleme */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Dali Hakkında ve Güncellemeler</h2>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Sürüm {appVersion}</span>
            <span className={styles.description}>
              Bugüne yer aç. Minimalist kişisel günlük çalışma planlayıcısı.
            </span>
          </div>

          <button
            type="button"
            className={styles.actionButtonOutline}
            onClick={handleCheckUpdate}
            disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
            title="Yeni sürüm kontrolü yap"
          >
            <RefreshCw
              size={13}
              style={{
                animation: updateState.status === 'checking' ? 'spin 1s linear infinite' : 'none',
              }}
            />
            <span>
              {updateState.status === 'checking' ? 'Kontrol Ediliyor...' : 'Güncellemeleri Kontrol Et'}
            </span>
          </button>
        </div>

        {/* Güncelleme Durumu Bildirimi */}
        {updateState.status === 'up-to-date' && (
          <div className={styles.updateCard} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <CheckCircle2 size={16} color="var(--success, #10b981)" />
            <span className={styles.statusText}>Dali en güncel sürümde. Yeni bir güncelleme yok.</span>
          </div>
        )}

        {updateState.status === 'available' && (
          <div className={styles.updateCard}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)' }}>
                  Yeni Sürüm Mevcut: v{updateState.version}
                </strong>
                <p className={styles.statusText} style={{ margin: '4px 0 0 0' }}>
                  {updateState.notes}
                </p>
              </div>
              <button
                type="button"
                className={styles.actionButtonPrimary}
                onClick={handleInstallUpdate}
              >
                <Download size={13} />
                <span>Güncelle ve Yeniden Başlat</span>
              </button>
            </div>
          </div>
        )}

        {updateState.status === 'downloading' && (
          <div className={styles.updateCard}>
            <span className={styles.statusText}>
              Güncelleme indiriliyor ve kuruluyor... {updateState.progress ?? 0}%
            </span>
            <div className={styles.progressBarTrack}>
              <div
                className={styles.progressBarFill}
                style={{ width: `${updateState.progress ?? 0}%` }}
              />
            </div>
          </div>
        )}

        {updateState.status === 'error' && (
          <div className={styles.updateCard}>
            <span className={styles.statusError}>
              {updateState.error}
            </span>
          </div>
        )}
      </section>
    </div>
  );
};
