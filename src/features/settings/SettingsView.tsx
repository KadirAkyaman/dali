import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Activity,
  BarChart3,
  BellRing,
  CalendarClock,
  CalendarHeart,
  CalendarRange,
  Camera,
  CheckCircle2,
  CircleDollarSign,
  Building2,
  Clipboard,
  Download,
  FilePlus2,
  FileText,
  Flame,
  FolderKanban,
  HardDrive,
  ImageDown,
  Inbox,
  Keyboard,
  KeyRound,
  LayoutGrid,
  Lock,
  type LucideIcon,
  Minimize2,
  Palette,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Timer,
  Upload,
} from 'lucide-react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useTasks } from '../../app/providers/TaskProvider';
import { ThemeMode, OptionalModuleKey, DEFAULT_ENABLED_MODULES, DEFAULT_AI_SETTINGS, AiAssistantSettings } from '../../types/settings';
import { UpdaterService, UpdateStatus } from '../../services/updaterService';
import { ModernSelect } from '../../components/ui/ModernSelect';
import { getOllamaRuntimeStatus, OllamaRuntimeStatus } from '../../services/aiAssistantService';
import { NotificationService } from '../../services/notificationService';
import { useDialog } from '../../app/providers/DialogProvider';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import {
  createDbSnapshot,
  getAutostartEnabled,
  listDbSnapshots,
  restoreDbSnapshot,
  SnapshotInfo,
} from '../../services/storageBridge';
import {
  decryptBackup,
  encryptBackup,
  hashPin,
  isEncryptedBackup,
} from '../../services/cryptoBackupService';
import { MascotEventType, notifyMascot } from '../../services/mascotBridge';
import { DaliMascotCharacter, MascotMood } from '../mascot/DaliMascotCharacter';
import type { MascotOutfit } from '../mascot/mascotEngine';
import styles from './SettingsView.module.css';

const MASCOT_OUTFITS: { id: MascotOutfit; label: string }[] = [
  { id: 'artist', label: 'Ressam' },
  { id: 'explorer', label: 'Dağcı' },
  { id: 'wizard', label: 'Büyücü' },
  { id: 'chef', label: 'Şef' },
  { id: 'gentleman', label: 'Centilmen' },
  { id: 'cyber', label: 'Siber' },
];

const MASCOT_SIZE_PRESETS = [
  { label: 'Mini', value: 0.65 },
  { label: 'Küçük', value: 0.8 },
  { label: 'Normal', value: 0.95 },
  { label: 'Büyük', value: 1.1 },
];

type SettingsCategory =
  | 'appearance'
  | 'modules'
  | 'workflow'
  | 'notifications'
  | 'widget'
  | 'security'
  | 'system';

const SETTINGS_CATEGORIES: {
  id: SettingsCategory;
  label: string;
  sub: string;
  icon: LucideIcon;
}[] = [
  { id: 'appearance', label: 'Görünüm & Tema', sub: 'Renk temaları ve arayüz', icon: Palette },
  { id: 'modules', label: 'Sol Menüler', sub: 'Tüm modülleri aç/kapat', icon: LayoutGrid },
  { id: 'workflow', label: 'Tarih & Görev Akışı', sub: 'Takvim ve aktarım', icon: CalendarClock },
  { id: 'notifications', label: 'Kısayol & Bildirim', sub: 'Kısayollar ve Windows', icon: BellRing },
  { id: 'widget', label: 'Mini Widget', sub: 'Şeffaflık ve filtreler', icon: Minimize2 },
  { id: 'security', label: 'Veri & Güvenlik', sub: 'PIN, yedek ve snapshot', icon: ShieldCheck },
  { id: 'system', label: 'Yapay Zeka & Sürüm', sub: 'Asistan ve güncelleme', icon: Sparkles },
];

const MODULE_ITEMS: {
  key: OptionalModuleKey;
  label: string;
  desc: string;
  icon: LucideIcon;
}[] = [
  { key: 'backlog', label: 'Bekleme Havuzu', desc: 'Tarihsiz görevler ve fikirler', icon: Inbox },
  { key: 'weekly', label: 'Haftalık Plan', desc: '7 günlük planlama görünümü', icon: CalendarRange },
  { key: 'projects', label: 'Projeler', desc: 'Kanban, zaman çizelgesi ve taşlar', icon: FolderKanban },
  { key: 'clients', label: 'Finans', desc: 'Gelir, gider, alacak ve kurum tahsilatları', icon: CircleDollarSign },
  { key: 'institutions', label: 'Kurumlar', desc: 'Kurum portföyü ve kurum bilgileri', icon: Building2 },
  { key: 'institution_content', label: 'Kurum İçerikleri', desc: 'Kurumlara bağlı tarihli içerik ve promptlar', icon: FileText },
  { key: 'focus', label: 'Odak Zamanlayıcı', desc: 'Pomodoro ve derin çalışma', icon: Timer },
  { key: 'habits', label: 'Alışkanlıklar', desc: 'Günlük zincir ve seri takibi', icon: Flame },
  { key: 'notes', label: 'Notlar', desc: 'Markdown not defteri', icon: FileText },
  { key: 'routines', label: 'Tekrarlananlar', desc: 'Haftalık ve aylık rutinler', icon: RotateCw },
  { key: 'special_days', label: 'Özel Günler', desc: 'Bayramlar, anmalar ve takvim', icon: CalendarHeart },
  { key: 'clipboard', label: 'Pano Geçmişi', desc: 'Ctrl+Shift+V metin & görsel', icon: Clipboard },
  { key: 'captures', label: 'Ekran Yakalamaları', desc: 'Ctrl+P çizim & kurum arşivi', icon: Camera },
  { key: 'pdf_tools', label: 'PDF Stüdyo', desc: 'Görselden PDF & PDF birleştirme', icon: FilePlus2 },
  { key: 'image_tools', label: 'Görsel Dönüştürücü', desc: 'WebP dönüştürme, boyut küçültme & meta temizliği', icon: ImageDown },
  { key: 'time_tracker', label: 'Süre Günlüğü', desc: 'Otomatik uygulama & sekme takibi', icon: Activity },
  { key: 'media', label: 'Medya İndirici', desc: 'Video/ses indirme ve kesit', icon: Download },
  { key: 'analytics', label: 'İstatistikler', desc: 'Verimlilik ve odak analizleri', icon: BarChart3 },
];

const AI_INDEX_SCOPES = [
  { id: 'tasks', label: 'Görevler ve günlük akış' },
  { id: 'projects', label: 'Projeler ve kilometre taşları' },
  { id: 'calendar', label: 'Takvim, özel günler ve tekrarlar' },
  { id: 'institution_content', label: 'Kurum içerikleri ve promptları' },
  { id: 'notes', label: 'Notlar' },
  { id: 'habits', label: 'Alışkanlıklar' },
  { id: 'routines', label: 'Haftalık rutinler' },
  { id: 'focus', label: 'Odak oturumları' },
  { id: 'finance', label: 'Kurumlar, gelirler, giderler ve alacaklar' },
  { id: 'clipboard', label: 'Pano geçmişindeki metinler' },
  { id: 'captures', label: 'Ekran görüntüleri ve OCR ile okunan metinler' },
  { id: 'activity', label: 'Uygulama kullanım özeti ve pencere başlıkları' },
  { id: 'memories', label: 'Kalıcı hafıza ve yanıt tercihleri' },
];

const AI_CHAT_MODEL_PRESETS = [
  { model: 'qwen3.5:9b-q4_K_M', label: '9B Q4 · Düşünme açık', detail: '6,6 GB' },
  { model: 'qwen3.5:4b', label: '4B · Düşünme kapalı', detail: '3,3–4 GB' },
];

const AiIndexScopeSettings: React.FC<{
  aiSettings: AiAssistantSettings;
  onUpdate: (updates: Partial<AiAssistantSettings>) => void;
  ollamaStatus?: OllamaRuntimeStatus | null;
  checkingOllama?: boolean;
  onCheckOllama?: () => void;
}> = ({ aiSettings, onUpdate, ollamaStatus, checkingOllama, onCheckOllama }) => {
  const selected = aiSettings.index_scopes ?? DEFAULT_AI_SETTINGS.index_scopes ?? [];
  return (
    <div className={styles.aiRuntimeCard}>
      <div className={styles.aiRuntimeHeader}>
        <div>
          <strong>Dali kaynakları · yerel RAG</strong>
          <span>Aranacak yerel kayıt türlerini seç. Pano ve finansı istediğin zaman dışarıda bırakabilirsin.</span>
          {aiSettings.provider === 'openai_compatible' && (
            <span>Sohbet mesajlarınla birlikte eşleşen yerel kayıt parçaları ve kalıcı hafıza bilgileri de yanıt için seçtiğin uzak sağlayıcıya gönderilir.</span>
          )}
        </div>
        {aiSettings.provider === 'openai_compatible' && onCheckOllama && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw size={14} className={checkingOllama ? styles.aiSpin : ''} />}
            onClick={onCheckOllama}
            disabled={checkingOllama}
          >
            {checkingOllama ? 'Kontrol ediliyor' : 'Yerel RAG bağlantısını kontrol et'}
          </Button>
        )}
      </div>
      {aiSettings.provider === 'openai_compatible' && ollamaStatus && (
        <div className={`${styles.aiRuntimeResult} ${ollamaStatus.available && ollamaStatus.embedding_model_installed ? styles.aiRuntimeReady : styles.aiRuntimeWarning}`}>
          <span>
            {!ollamaStatus.available
              ? ollamaStatus.error || 'Yerel Ollama servisine bağlanılamadı.'
              : ollamaStatus.embedding_model_installed
                ? `${aiSettings.embedding_model || 'bge-m3'} yerel arama için hazır.`
                : `${aiSettings.embedding_model || 'bge-m3'} kurulu değil.`}
          </span>
          {ollamaStatus.available && !ollamaStatus.embedding_model_installed && <code>ollama pull {aiSettings.embedding_model || 'bge-m3'}</code>}
        </div>
      )}
      <div className={styles.aiSourceList}>
        {AI_INDEX_SCOPES.map((source) => (
          <label key={source.id} className={styles.aiSourceOption}>
            <input
              type="checkbox"
              checked={selected.includes(source.id)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...selected, source.id]
                  : selected.filter((item) => item !== source.id);
                onUpdate({ index_scopes: next, memory_scope_configured: true });
              }}
            />
            <span>{source.label}</span>
          </label>
        ))}
      </div>
      <div className={styles.aiRuntimeHint}>
        Hassas geçmişin indeks saklama süresi
        <ModernSelect
          size="sm"
          ariaLabel="AI kişisel indeks saklama süresi"
          value={String(aiSettings.index_retention_days ?? 0)}
          onChange={(val) => onUpdate({ index_retention_days: Number(val) as 0 | 30 | 90 | 365 })}
          options={[
            { value: '0', label: 'Süresiz · tüm yerel geçmiş' },
            { value: '30', label: 'Son 30 gün' },
            { value: '90', label: 'Son 90 gün' },
            { value: '365', label: 'Son 1 yıl' },
          ]}
        />
        <span>Yalnızca pano, ekran görüntüsü OCR’ı ve uygulama kullanım kayıtlarının arama indeksini etkiler. Kaynak kayıtların kendisi silinmez.</span>
      </div>
      <div className={styles.aiRuntimeHint}>
        Yerel Ollama ve {aiSettings.embedding_model || 'bge-m3'} gereklidir. Seçimleri değiştirdikten sonra Dali Yardımcı’da “Veri dizini”ni yenile; eski indeks yenisi hazır olana kadar korunur.
      </div>
    </div>
  );
};

const MAX_BACKUP_IMPORT_BYTES = 100 * 1024 * 1024;

export const SettingsView: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('appearance');
  const [mascotPreviewMood, setMascotPreviewMood] = useState<MascotMood>('idle');
  const [mascotPreviewArt, setMascotPreviewArt] = useState(0);
  const mascotPreviewTimerRef = useRef<number | null>(null);

  const previewMascotReaction = (mood: MascotMood, eventType: MascotEventType) => {
    if (mascotPreviewTimerRef.current) {
      window.clearTimeout(mascotPreviewTimerRef.current);
      mascotPreviewTimerRef.current = null;
    }
    if (mood === 'painting') {
      setMascotPreviewArt((prev) => (prev + 1) % 4);
    }
    setMascotPreviewMood(mood);
    void notifyMascot(eventType);
    if (mood !== 'idle') {
      mascotPreviewTimerRef.current = window.setTimeout(() => {
        setMascotPreviewMood('idle');
        mascotPreviewTimerRef.current = null;
      }, mood === 'painting' || mood === 'climbing' ? 7000 : 3800);
    }
  };
  const { exportData, importData, settings, updateSettings, refreshProjects, refreshTasks, setFeedback } = useTasks();
  const { alert: showAlert, confirm } = useDialog();
  const [notificationPermission, setNotificationPermission] = useState<string>('default');
  const [shortcutStatus, setShortcutStatus] = useState<{ shortcut: string; registered: boolean } | null>(null);
  const [updateState, setUpdateState] = useState<UpdateStatus>({ status: 'idle' });
  const [ollamaStatus, setOllamaStatus] = useState<OllamaRuntimeStatus | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.10.2';

  // Şifreli yedek & PIN state
  const [isEncryptModalOpen, setIsEncryptModalOpen] = useState(false);
  const [encryptPass, setEncryptPass] = useState('');
  const [encryptPassConfirm, setEncryptPassConfirm] = useState('');

  const checkOllama = async () => {
    setCheckingOllama(true);
    try {
      setOllamaStatus(
        await getOllamaRuntimeStatus(
          settings.ai_settings?.provider === 'ollama'
            ? settings.ai_settings.endpoint || DEFAULT_AI_SETTINGS.endpoint
            : DEFAULT_AI_SETTINGS.endpoint,
          settings.ai_settings?.provider === 'ollama'
            ? settings.ai_settings.model || DEFAULT_AI_SETTINGS.model
            : DEFAULT_AI_SETTINGS.model,
          settings.ai_settings?.embedding_model || DEFAULT_AI_SETTINGS.embedding_model || 'bge-m3'
        )
      );
    } catch (error) {
      setOllamaStatus({
        available: false,
        model_installed: false,
        models: [],
        error: error instanceof Error ? error.message : 'Ollama bağlantısı kontrol edilemedi.',
        embedding_model_installed: false,
      });
    } finally {
      setCheckingOllama(false);
    }
  };
  const [pendingEncryptedImport, setPendingEncryptedImport] = useState<string | null>(null);
  const [decryptPass, setDecryptPass] = useState('');
  const [cryptoBusy, setCryptoBusy] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);

  const refreshSnapshots = useCallback(async () => {
    if (!isTauri()) return;
    setSnapshotsLoading(true);
    try {
      const list = await listDbSnapshots();
      setSnapshots(list);
    } catch {
      setSnapshots([]);
    } finally {
      setSnapshotsLoading(false);
    }
  }, []);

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
    if (isTauri()) {
      refreshSnapshots();
      getAutostartEnabled()
        .then((enabled) => {
          if (enabled !== settings.launch_on_startup) {
            updateSettings({ launch_on_startup: enabled });
          }
        })
        .catch(() => {});
      invoke<{ shortcut: string; registered: boolean }>('get_global_shortcut_status')
        .then((status) => setShortcutStatus(status))
        .catch(() => {});
    }
  }, [refreshSnapshots]);

  const handleRequestPermissionExplicit = async () => {
    const granted = await NotificationService.requestPermission();
    setNotificationPermission(granted ? 'granted' : 'denied');
    if (granted) {
      await updateSettings({ notifications_enabled: true });
      await NotificationService.sendNotification(
        'Dali · Bildirim İzni Onaylandı',
        'Görev hatırlatıcıları ve özel gün uyarıları Windows bildirim merkezine gönderilecek.'
      );
      setFeedback('Windows bildirim izni onaylandı.');
    } else {
      await showAlert({
        title: 'Bildirim İzni Gerekli',
        message:
          'Windows bildirim izni henüz verilmedi. Windows Ayarları > Sistem > Bildirimler bölümünden Dali bildirimlerini açabilirsiniz.',
      });
    }
  };

  const handleSendTestNotification = async () => {
    const granted = await NotificationService.ensurePermission();
    setNotificationPermission(granted ? 'granted' : 'denied');
    const sent = await NotificationService.sendNotification(
      'Dali · Test Bildirimi',
      'Masaüstü bildirimleri ve görev hatırlatıcıları sorunsuz çalışıyor.'
    );
    if (sent) {
      setFeedback('Test bildirimi Windows bildirim merkezine gönderildi.');
    } else {
      await showAlert({
        title: 'Bildirim Gönderilemedi',
        message: 'Windows Ayarları > Sistem > Bildirimler kısmından Dali bildirimlerine izin verildiğini kontrol edin.',
      });
    }
  };

  const handleShortcutChange = async (newShortcut: string) => {
    await updateSettings({ global_capture_shortcut: newShortcut });
    if (isTauri()) {
      try {
        const applied = await invoke<string>('set_global_capture_shortcut', { shortcut: newShortcut });
        setShortcutStatus({ shortcut: applied, registered: true });
        setFeedback(`Global kısayol "${applied}" olarak güncellendi.`);
      } catch (err) {
        setShortcutStatus({ shortcut: newShortcut, registered: false });
        await showAlert({
          title: 'Kısayol Başka Bir Uygulama Tarafından Kullanılıyor',
          message: `${String(err)}\n\nBaşka bir tuş kombinasyonu (ör. Ctrl+Shift+Space veya Ctrl+.) seçebilirsin.`,
        });
      }
    }
  };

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

  const handleEncryptedExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (encryptPass.length < 4) {
      await showAlert({ title: 'Geçersiz Parola', message: 'En az 4 karakterli bir parola belirleyin.' });
      return;
    }
    if (encryptPass !== encryptPassConfirm) {
      await showAlert({ title: 'Parola Eşleşmiyor', message: 'İki parola alanı birbiriyle aynı olmalıdır.' });
      return;
    }
    setCryptoBusy(true);
    try {
      const plaintext = await exportData({ includeSecrets: true });
      const encrypted = await encryptBackup(plaintext, encryptPass);
      const blob = new Blob([encrypted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dali-sifreli-yedek-${new Date().toISOString().substring(0, 10)}.dalibackup`;
      a.click();
      URL.revokeObjectURL(url);
      setIsEncryptModalOpen(false);
      setEncryptPass('');
      setEncryptPassConfirm('');
      setFeedback('Şifreli .dalibackup yedeği oluşturuldu.');
    } catch (err: any) {
      await showAlert({ title: 'Şifreleme Hatası', message: err?.message || 'Yedek şifrelenemedi.' });
    } finally {
      setCryptoBusy(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_IMPORT_BYTES) {
      void showAlert({
        title: 'Yedek dosyası çok büyük',
        message: 'Bellek kullanımını korumak için 100 MB üzerindeki yedekler içe aktarılamaz.',
      });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      if (isEncryptedBackup(content)) {
        setPendingEncryptedImport(content);
        setDecryptPass('');
      } else {
        await importData(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmDecryptImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedImport) return;
    setCryptoBusy(true);
    try {
      const plaintext = await decryptBackup(pendingEncryptedImport, decryptPass);
      await importData(plaintext);
      setPendingEncryptedImport(null);
      setDecryptPass('');
    } catch (err: any) {
      await showAlert({
        title: 'Şifre Çözülemedi',
        message: err?.message || 'Parola hatalı veya yedek dosyası bozuk.',
      });
    } finally {
      setCryptoBusy(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      await showAlert({ title: 'Geçersiz PIN', message: 'PIN 4 ile 6 basamaklı yalnızca rakamlardan oluşmalıdır.' });
      return;
    }
    const pinHash = await hashPin(newPin);
    await updateSettings({ pin_lock_enabled: true, pin_hash: pinHash });
    setNewPin('');
    setFeedback('Uygulama PIN kilidi etkinleştirildi.');
  };

  const handleDisablePin = async () => {
    const ok = await confirm({
      title: 'PIN Kilidini Kaldır',
      message: 'Açılışta PIN doğrulaması devre dışı bırakılacak. Devam edilsin mi?',
      confirmLabel: 'Kaldır',
      tone: 'danger',
    });
    if (!ok) return;
    await updateSettings({ pin_lock_enabled: false, pin_hash: null });
    setFeedback('PIN kilidi kaldırıldı.');
  };

  const handleCreateSnapshotNow = async () => {
    try {
      await createDbSnapshot();
      await refreshSnapshots();
      setFeedback('Yerel SQLite anlık yedeği oluşturuldu.');
    } catch (err: any) {
      await showAlert({ title: 'Snapshot Hatası', message: err?.message || 'Snapshot alınamadı.' });
    }
  };

  const handleRestoreSnapshot = async (filename: string) => {
    const ok = await confirm({
      title: 'Anlık Yedeğe Geri Dön',
      message: `"${filename}" yedek noktası geri yüklenecek. Mevcut veriler bu snapshot ile değiştirilecek.`,
      confirmLabel: 'Geri Yükle',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await restoreDbSnapshot(filename);
      refreshProjects();
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('dali:storage-synced'));
      setFeedback('Snapshot başarıyla geri yüklendi.');
    } catch (err: any) {
      await showAlert({ title: 'Geri Yükleme Hatası', message: err?.message || 'Snapshot geri yüklenemedi.' });
    }
  };

  const handleToggleModule = async (key: OptionalModuleKey) => {
    const currentModules = { ...DEFAULT_ENABLED_MODULES, ...(settings.enabled_modules || {}) };
    await updateSettings({
      enabled_modules: {
        ...currentModules,
        [key]: !currentModules[key],
      },
    });
  };

  const THEME_OPTIONS: { id: ThemeMode; label: string; bg: string; accent: string; isDark: boolean }[] = [
    { id: 'dark', label: 'Klasik Koyu', bg: '#121312', accent: '#6E94FF', isDark: true },
    { id: 'oled', label: 'Saf OLED', bg: '#000000', accent: '#818CF8', isDark: true },
    { id: 'midnight', label: 'Gece Mavisi', bg: '#0A0F1A', accent: '#38BDF8', isDark: true },
    { id: 'forest', label: 'Zümrüt Ormanı', bg: '#07110B', accent: '#10B981', isDark: true },
    { id: 'amethyst', label: 'Ametist Moru', bg: '#0D0918', accent: '#C084FC', isDark: true },
    { id: 'espresso', label: 'Sıcak Espresso', bg: '#130F0C', accent: '#E58D2B', isDark: true },
    { id: 'light', label: 'Minimalist Açık', bg: '#F8F8F7', accent: '#2F5BE7', isDark: false },
    { id: 'sage', label: 'Adaçayı Yeşili', bg: '#F2F5F2', accent: '#3F7D5C', isDark: false },
    { id: 'slate', label: 'Nordic Mavi', bg: '#F1F4F8', accent: '#3D6691', isDark: false },
    { id: 'peach', label: 'Şeftali', bg: '#F8F3F0', accent: '#BF5B3E', isDark: false },
    { id: 'mocha', label: 'Sıcak Kahve', bg: '#F5F2EE', accent: '#7D5D46', isDark: false },
    { id: 'system', label: 'Sistem Tercihi', bg: '#1C1D1B', accent: '#6E94FF', isDark: false },
  ];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Ayarlar</h1>
        <span className={styles.subTitle}>
          Çalışma alanını, sol menüleri, kısayolları ve güvenlik tercihlerini düzenli kategorilerden yönet.
        </span>
      </header>

      <div className={styles.settingsLayout}>
        <nav className={styles.navCol} aria-label="Ayar kategorileri">
          {SETTINGS_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <div className={styles.navItemGroup} key={cat.id}>
                <button
                  type="button"
                  className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span className={styles.navIcon}>
                    <Icon size={15} />
                  </span>
                  <span className={styles.navText}>
                    <span>{cat.label}</span>
                    <span className={styles.navSub}>{cat.sub}</span>
                  </span>
                </button>
                {cat.id === 'system' && (
                  <div className={styles.quickUpdateBox}>
                    <button
                      type="button"
                      className={styles.quickUpdateButton}
                      onClick={() => void handleCheckUpdate()}
                      disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                    >
                      <RefreshCw size={13} className={updateState.status === 'checking' ? styles.quickUpdateSpin : undefined} />
                      <span>{updateState.status === 'checking' ? 'Kontrol ediliyor…' : 'Güncellemeleri Kontrol Et'}</span>
                    </button>

                    {updateState.status === 'up-to-date' && (
                      <div className={styles.quickUpdateStatusOk}>
                        <CheckCircle2 size={13} />
                        <span>En güncel sürümde (v{appVersion})</span>
                      </div>
                    )}

                    {updateState.status === 'available' && (
                      <div className={styles.quickUpdateAvailable}>
                        <div className={styles.quickUpdateVersionRow}>
                          <strong>Yeni sürüm: v{updateState.version}</strong>
                          {updateState.notes && <small>{updateState.notes}</small>}
                        </div>
                        <button
                          type="button"
                          className={styles.quickInstallButton}
                          onClick={handleInstallUpdate}
                        >
                          <Download size={12} />
                          <span>Güncelle ve Yeniden Başlat</span>
                        </button>
                      </div>
                    )}

                    {updateState.status === 'downloading' && (
                      <div className={styles.quickUpdateDownloading}>
                        <span>İndiriliyor… {updateState.progress ?? 0}%</span>
                        <div className={styles.progressBarTrack}>
                          <div
                            className={styles.progressBarFill}
                            style={{ width: `${updateState.progress ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {updateState.status === 'error' && (
                      <div className={styles.quickUpdateError}>
                        {updateState.error}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className={styles.contentCol}>
          {/* Görünüm ve Renk Temaları */}
          {activeCategory === 'appearance' && (
            <section className={styles.section}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIcon}>
                  <Palette size={17} />
                </span>
                <div className={styles.sectionHeaderText}>
                  <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    Görünüm ve Renk Temaları
                  </h2>
                  <span className={styles.sectionHeaderSub}>
                    Dali'nin genel atmosferini ve renk paletini seç.
                  </span>
                </div>
              </div>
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
          )}

          {/* Dali Masaüstü Maskotu */}
          {activeCategory === 'appearance' && (
            <section className={styles.section}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIcon}>
                  <Sparkles size={17} />
                </span>
                <div className={styles.sectionHeaderText}>
                  <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    Dali Masaüstü Maskotu
                  </h2>
                  <span className={styles.sectionHeaderSub}>
                    Görev çubuğunda yaşayan, tırmanan, kahve içen, müzik dinleyen, şifre yazarken gözlerini kapatan ve kıyafeti değiştirilebilen bıyıklı mandalina arkadaşın.
                  </span>
                </div>
              </div>

              <div className={styles.mascotHero}>
                <div
                  className={styles.mascotPreviewStage}
                  onClick={() => previewMascotReaction('petted', 'test_excited')}
                  title="Sevmek için tıkla!"
                >
                  <div className={styles.mascotPreviewInner}>
                    <DaliMascotCharacter
                      mood={mascotPreviewMood}
                      facing={1}
                      squash={{ sx: 1, sy: 1 }}
                      tiltDeg={0}
                      isBlinking={false}
                      isAirborne={mascotPreviewMood === 'climbing'}
                      artworkIndex={mascotPreviewArt}
                      scale={0.95}
                      outfit={settings.mascot_outfit ?? 'artist'}
                    />
                  </div>
                </div>
                <div className={styles.mascotHeroText}>
                  <span className={styles.mascotHeroTitle}>Bıyıklı Mandalina · Etkileşim & Animasyonlar</span>
                  <span className={styles.mascotHeroDesc}>
                    Sürükleyip fırlatabilir, okşayarak sevebilir, şifre yazarken gözlerini kapatmasını izleyebilirsin. Kazma küreğiyle iple yukarı tırmandığında <strong>fareyle ipine tıklayıp keserek düşürebilirsin! ✂️</strong>
                  </span>
                  <div className={styles.mascotActionsRow}>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('climbing', 'test_climb')}
                    >
                      ⛏️ Tırman
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('privacy', 'test_privacy')}
                    >
                      🙈 Şifre Gizle
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('coffee', 'test_coffee')}
                    >
                      ☕ Kahve
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('music', 'test_music')}
                    >
                      🎧 Müzik
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('reading', 'test_reading')}
                    >
                      📖 Kitap
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('juggling', 'test_juggling')}
                    >
                      🤹 Jonglör
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('painting', 'test_paint')}
                    >
                      🎨 Resim Çiz
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('celebrating', 'test_celebrate')}
                    >
                      🎉 Sevin
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('focus_cheer', 'test_focus')}
                    >
                      🎯 Odak
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('sleeping', 'test_sleep')}
                    >
                      😴 Uyu
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('falling', 'test_jump')}
                    >
                      🦘 Zıpla
                    </button>
                    <button
                      type="button"
                      className={styles.mascotActionChip}
                      disabled={(settings.mascot_enabled ?? true) === false}
                      onClick={() => previewMascotReaction('idle', 'reset_position')}
                    >
                      🐾 Görev Çubuğuna Getir
                    </button>
                  </div>
                </div>
              </div>

              {/* Kıyafet Gardırobu */}
              <div className={styles.labelCol} style={{ marginTop: 12 }}>
                <span className={styles.label}>Kıyafet & Kostüm Gardırobu ({MASCOT_OUTFITS.length} Stil)</span>
                <span className={styles.description}>
                  Mandalina arkadaşının şapka, fular ve aksesuar stilini dilediğin gibi değiştir.
                </span>
                <div className={styles.mascotOutfitGrid}>
                  {MASCOT_OUTFITS.map((item) => {
                    const active = (settings.mascot_outfit ?? 'artist') === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`${styles.mascotOutfitCard} ${active ? styles.mascotOutfitCardActive : ''}`}
                        onClick={() => updateSettings({ mascot_outfit: item.id })}
                      >
                        <div className={styles.mascotOutfitThumb}>
                          <div className={styles.mascotOutfitThumbInner}>
                            <DaliMascotCharacter
                              mood="idle"
                              facing={1}
                              squash={{ sx: 1, sy: 1 }}
                              tiltDeg={0}
                              isBlinking={false}
                              isAirborne={false}
                              artworkIndex={0}
                              scale={1}
                              outfit={item.id}
                            />
                          </div>
                        </div>
                        <span className={styles.mascotOutfitName}>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Boyut Kontrolü */}
              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>Maskot Boyutu</span>
                  <span className={styles.description}>
                    Maskotu ekranda dilediğin kadar küçült veya büyüt (%55 – %115).
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                  <div className={styles.sliderRow}>
                    <input
                      type="range"
                      min="55"
                      max="115"
                      step="5"
                      value={Math.round((settings.mascot_scale ?? 0.85) * 100)}
                      onChange={(e) => {
                        const pct = parseInt(e.target.value, 10);
                        void updateSettings({ mascot_scale: pct / 100 });
                      }}
                      className={styles.rangeSlider}
                    />
                    <span className={styles.sliderBadge}>%{Math.round((settings.mascot_scale ?? 0.85) * 100)}</span>
                  </div>
                  <div className={styles.mascotSizePresets}>
                    {MASCOT_SIZE_PRESETS.map((preset) => {
                      const active = Math.abs((settings.mascot_scale ?? 0.85) - preset.value) < 0.03;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          className={`${styles.segmentButton} ${active ? styles.segmentButtonActive : ''}`}
                          onClick={() => updateSettings({ mascot_scale: preset.value })}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>Masaüstü Maskotunu Aktif Et</span>
                  <span className={styles.description}>
                    Dali mandalina maskotu Windows görev çubuğunun üstünde ve uygulamaların önünde yaşar. İstediğin an kapatabilirsin.
                  </span>
                </div>
                <button
                  type="button"
                  className={`${styles.toggleSwitch} ${
                    (settings.mascot_enabled ?? true) ? styles.toggleSwitchChecked : ''
                  }`}
                  onClick={() => updateSettings({ mascot_enabled: !(settings.mascot_enabled ?? true) })}
                  aria-label="Masaüstü maskotunu aç veya kapat"
                >
                  <div className={styles.toggleThumb} />
                </button>
              </div>

              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>Görev Çubuğunda Otomatik Gezinme</span>
                  <span className={styles.description}>
                    Açıkken maskot belirli aralıklarla görev çubuğu boyunca yürüyerek keşfe çıkar; kapalıyken bıraktığın yerde bekler.
                  </span>
                </div>
                <button
                  type="button"
                  className={`${styles.toggleSwitch} ${
                    (settings.mascot_roam ?? true) ? styles.toggleSwitchChecked : ''
                  }`}
                  onClick={() => updateSettings({ mascot_roam: !(settings.mascot_roam ?? true) })}
                  aria-label="Görev çubuğunda gezinmeyi aç veya kapat"
                >
                  <div className={styles.toggleThumb} />
                </button>
              </div>

              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>Konuşma Baloncukları</span>
                  <span className={styles.description}>
                    Görev oluşturduğunda, tamamladığında veya sevdiğinde maskotun üzerindeki tatlı Türkçe tepki baloncuklarını gösterir.
                  </span>
                </div>
                <button
                  type="button"
                  className={`${styles.toggleSwitch} ${
                    (settings.mascot_bubbles ?? true) ? styles.toggleSwitchChecked : ''
                  }`}
                  onClick={() => updateSettings({ mascot_bubbles: !(settings.mascot_bubbles ?? true) })}
                  aria-label="Konuşma baloncuklarını aç veya kapat"
                >
                  <div className={styles.toggleThumb} />
                </button>
              </div>
            </section>
          )}

      {/* Masaüstü Mini Widget Ayarları */}
      {activeCategory === 'widget' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <Minimize2 size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Masaüstü Mini Widget Ayarları
            </h2>
            <span className={styles.sectionHeaderSub}>
              Yüzen mini pencerenin saydamlığını, boyutunu ve görev filtrelerini yönet.
            </span>
          </div>
        </div>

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
      )}

      {/* Bölgesel & Takvim Tercihleri */}
      {activeCategory === 'workflow' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <CalendarClock size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Tarih ve Saat Tercihleri
            </h2>
            <span className={styles.sectionHeaderSub}>
              Hafta başlangıcı ve saat gösterim biçimini belirle.
            </span>
          </div>
        </div>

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
      )}

      {/* Görev Aktarımı */}
      {activeCategory === 'workflow' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <RotateCw size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Görev Aktarımı ve Kapanış
            </h2>
            <span className={styles.sectionHeaderSub}>
              Tamamlanmayan görevlerin sonraki güne devir kuralları.
            </span>
          </div>
        </div>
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

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Gün Sonu Kapanış Ritüeli</span>
            <span className={styles.description}>
              Akşam saatinde gün özeti ve yarına aktarım hatırlatmasını etkinleştirir.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="time"
              aria-label="Gün sonu kapanış saati"
              value={settings.daily_shutdown_time || '18:00'}
              onChange={(e) => updateSettings({ daily_shutdown_time: e.target.value || '18:00' })}
              className={styles.timeInput}
              disabled={!settings.daily_shutdown_enabled}
            />
            <button
              type="button"
              className={`${styles.toggleSwitch} ${
                settings.daily_shutdown_enabled ? styles.toggleSwitchChecked : ''
              }`}
              onClick={() => updateSettings({ daily_shutdown_enabled: !settings.daily_shutdown_enabled })}
              aria-label="Gün sonu kapanış ritüelini aç veya kapat"
            >
              <div className={styles.toggleThumb} />
            </button>
          </div>
        </div>
      </section>
      )}

      {/* Hatırlatıcılar ve Bildirimler (Faz 2) */}
      {activeCategory === 'notifications' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <BellRing size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Hatırlatıcılar ve Windows Bildirimleri
            </h2>
            <span className={styles.sectionHeaderSub}>
              Bildirim izinleri, test bildirimi ve sessiz saat aralıkları.
            </span>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>
              Masaüstü Bildirimleri{' '}
              <span
                style={{
                  marginLeft: 6,
                  fontSize: 11,
                  fontWeight: 600,
                  color: notificationPermission === 'granted' ? 'var(--success)' : 'var(--warning)',
                }}
              >
                ({notificationPermission === 'granted' ? 'İzin Onaylı' : 'İzin Bekleniyor'})
              </span>
            </span>
            <span className={styles.description}>
              {notificationPermission === 'denied'
                ? 'Windows bildirim izni kapalı. Aşağıdan izin isteyebilir veya Windows Ayarları > Bildirimler bölümünden açabilirsin.'
                : 'Saatli görevler, odak bitişi ve yaklaşan özel günler için Windows masaüstü bildirimi al.'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {notificationPermission !== 'granted' && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={handleRequestPermissionExplicit}
              >
                İzni Onayla
              </button>
            )}
            <button
              type="button"
              className={styles.actionButton}
              onClick={handleSendTestNotification}
            >
              Test Gönder
            </button>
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

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Dali Yardımcı · Geciken Tahsilat Uyarıları</span>
            <span className={styles.description}>
              Ödeme aralığı geçen kurumları bildirimle hatırlatır. Her kurum ve ay için bildirim bir kez gönderilir; sessiz saatler ve ana bildirim ayarı geçerlidir.
            </span>
          </div>
          <button
            type="button"
            className={`${styles.toggleSwitch} ${settings.ai_proactive_receivables_enabled ? styles.toggleSwitchChecked : ''}`}
            onClick={() => updateSettings({ ai_proactive_receivables_enabled: !settings.ai_proactive_receivables_enabled })}
            disabled={!settings.notifications_enabled}
            aria-label="Dali Yardımcı geciken tahsilat uyarılarını aç veya kapat"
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
      )}

      {/* Masaüstü ve Sistem Entegrasyonu (Faz 3) */}
      {activeCategory === 'notifications' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <Keyboard size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Sistem Kısayolları ve Başlangıç
            </h2>
            <span className={styles.sectionHeaderSub}>
              Global klavye kısayolları ve Windows açılış entegrasyonu.
            </span>
          </div>
        </div>

        <div className={styles.shortcutSummaryList}>
          <div className={styles.shortcutSummaryItem}>
            <span>Hızlı Görev / Not</span>
            <kbd className={styles.kbdBadge}>{settings.global_capture_shortcut || 'Ctrl+Space'}</kbd>
          </div>
          <div className={styles.shortcutSummaryItem}>
            <span>Pano Geçmişi</span>
            <kbd className={styles.kbdBadge}>Ctrl+Shift+V</kbd>
          </div>
          <div className={styles.shortcutSummaryItem}>
            <span>Ekran Yakalama & Çizim</span>
            <kbd className={styles.kbdBadge}>Ctrl+P</kbd>
          </div>
        </div>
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

        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>
              Global Hızlı Yakalama Kısayolu
              {shortcutStatus && (
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: 11,
                    fontWeight: 600,
                    color: shortcutStatus.registered ? 'var(--success)' : 'var(--warning)',
                  }}
                >
                  ({shortcutStatus.registered ? 'OS Aktif' : 'Uygulama İçi · OS Çakışması'})
                </span>
              )}
            </span>
            <span className={styles.description}>
              Spotlight hızlı görev/not penceresini açan tuş kombinasyonu. Windows başka bir uygulamaya ayırdıysa alternatif seçebilirsin.
            </span>
          </div>

          <ModernSelect
            ariaLabel="Global hızlı yakalama kısayolu"
            value={settings.global_capture_shortcut || 'Ctrl+Space'}
            onChange={(val) => void handleShortcutChange(val)}
            options={[
              { value: 'Ctrl+Space', label: 'Ctrl + Space' },
              { value: 'Ctrl+Shift+Space', label: 'Ctrl + Shift + Space' },
              { value: 'Alt+Space', label: 'Alt + Space' },
              { value: 'Ctrl+Period', label: 'Ctrl + .' },
              { value: 'Ctrl+Shift+D', label: 'Ctrl + Shift + D' },
            ]}
          />
        </div>
      </section>
      )}

      {/* Çalışma Alanı Modülleri (G1) */}
      {activeCategory === 'modules' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <LayoutGrid size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Sol Menüler ve Çalışma Alanı Modülleri
            </h2>
            <span className={styles.sectionHeaderSub}>
              Kenar çubuğunda hangi modüllerin görüneceğini aç/kapat; kapatılan modüllerin verileri silinmez.
            </span>
          </div>
          <button
            type="button"
            className={styles.actionButtonOutline}
            onClick={() => window.dispatchEvent(new CustomEvent('dali:open-onboarding'))}
          >
            <Sparkles size={14} />
            <span>Kurulum Sihirbazı</span>
          </button>
        </div>

        <div className={styles.moduleCardGrid}>
          {MODULE_ITEMS.map(({ key, label, desc, icon: Icon }) => {
            const active = (settings.enabled_modules?.[key] ?? true) !== false;
            return (
              <button
                key={key}
                type="button"
                className={`${styles.moduleCardBtn} ${active ? styles.moduleCardBtnActive : ''}`}
                onClick={() => handleToggleModule(key)}
                aria-pressed={active}
              >
                <div className={styles.moduleCardLeft}>
                  <span className={styles.moduleCardIcon}>
                    <Icon size={15} />
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <span className={styles.moduleCardTitle}>{label}</span>
                    <span className={styles.moduleCardDesc}>{desc}</span>
                  </div>
                </div>
                <div
                  className={`${styles.toggleSwitch} ${active ? styles.toggleSwitchChecked : ''}`}
                  style={{ pointerEvents: 'none', transform: 'scale(0.85)' }}
                >
                  <div className={styles.toggleThumb} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
      )}

      {/* Güvenlik ve PIN Kilidi (G3) */}
      {activeCategory === 'security' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <Lock size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Güvenlik ve Gizlilik
            </h2>
            <span className={styles.sectionHeaderSub}>
              Açılışta PIN kilidi koruması ve gizlilik seçenekleri.
            </span>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Uygulama PIN Kilidi</span>
            <span className={styles.description}>
              {settings.pin_lock_enabled
                ? 'Açılışta 4–6 haneli PIN koruması aktif.'
                : 'Çalışma alanını açılışta korumak için 4–6 haneli bir PIN belirleyin.'}
            </span>
          </div>

          {settings.pin_lock_enabled ? (
            <button type="button" className={styles.actionButtonOutline} onClick={handleDisablePin}>
              <Lock size={14} />
              <span>PIN Kilidini Kaldır</span>
            </button>
          ) : (
            <form className={styles.inlineForm} onSubmit={handleSavePin}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="4–6 haneli PIN"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                className={styles.textInput}
                aria-label="Yeni PIN Kodu"
              />
              <button type="submit" className={styles.actionButtonPrimary}>
                <ShieldCheck size={14} />
                <span>PIN Ayarla</span>
              </button>
            </form>
          )}
        </div>
      </section>
      )}

      {/* Yapay Zeka Asistanı (Opsiyonel · Varsayılan Kapalı) */}
      {activeCategory === 'system' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <Sparkles size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Yapay Zeka Asistanı (Opsiyonel)
            </h2>
            <span className={styles.sectionHeaderSub}>
              Yerel Ollama veya kendi API anahtarınla isteğe bağlı akıllı asistan.
            </span>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>AI Yardımcısını Etkinleştir</span>
            <span className={styles.description}>
              Yerel Ollama veriyi bu cihazda tutar. OpenAI uyumlu sağlayıcı seçersen sohbet mesajların, eşleşen Dali kaynakları ve kalıcı hafıza bilgileri o sunucuya iletilir.
            </span>
          </div>

          <button
            type="button"
            className={`${styles.toggleSwitch} ${
              settings.ai_settings?.enabled ? styles.toggleSwitchChecked : ''
            }`}
            onClick={() =>
              updateSettings({
                ai_settings: {
                  ...(settings.ai_settings || DEFAULT_AI_SETTINGS),
                  enabled: !settings.ai_settings?.enabled,
                },
              })
            }
            aria-label="Yapay Zeka Asistanını aç veya kapat"
          >
            <div className={styles.toggleThumb} />
          </button>
        </div>

        {settings.ai_settings?.enabled && (
          <>
            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>Sağlayıcı</span>
                <span className={styles.description}>
                  Ücretsiz çevrimdışı kullanım için Ollama veya harici uyumlu uç nokta seçin.
                </span>
              </div>
              <ModernSelect
                ariaLabel="AI Sağlayıcı"
                value={settings.ai_settings.provider}
                onChange={(val) => {
                  const provider = val as 'ollama' | 'openai_compatible';
                  updateSettings({
                    ai_settings: {
                      ...settings.ai_settings,
                      provider,
                      endpoint:
                        provider === 'ollama'
                          ? 'http://localhost:11434'
                          : settings.ai_settings.endpoint === 'http://localhost:11434'
                            ? 'https://api.openai.com'
                            : settings.ai_settings.endpoint,
                      model:
                        provider === 'ollama'
                          ? settings.ai_settings.model === 'gpt-4o-mini'
                            ? DEFAULT_AI_SETTINGS.model
                            : settings.ai_settings.model
                          : settings.ai_settings.model === 'llama3.1:8b' ||
                              settings.ai_settings.model.startsWith('qwen3.5:')
                            ? 'gpt-4o-mini'
                            : settings.ai_settings.model,
                    },
                  });
                }}
                options={[
                  { value: 'ollama', label: 'Yerel Ollama (Offline)' },
                  { value: 'openai_compatible', label: 'OpenAI Uyumlu (BYOK)' },
                ]}
              />
            </div>

            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>Uç Nokta URL (Endpoint)</span>
                <span className={styles.description}>
                  Yalnızca yerel localhost HTTP veya güvenli HTTPS adresleri kabul edilir.
                </span>
              </div>
              <input
                type="url"
                aria-label="AI Endpoint URL"
                className={styles.textInput}
                value={settings.ai_settings.endpoint}
                onChange={(e) =>
                  updateSettings({
                    ai_settings: { ...settings.ai_settings, endpoint: e.target.value },
                  })
                }
                placeholder="http://localhost:11434"
              />
            </div>

            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>Model Adı</span>
                <span className={styles.description}>Genel sohbet ve daha güçlü akıl yürütme için ana model.</span>
              </div>
              <div className={styles.aiModelControls}>
                <input
                  type="text"
                  aria-label="AI Model Adı"
                  className={styles.textInput}
                  value={settings.ai_settings.model}
                  onChange={(e) =>
                    updateSettings({
                      ai_settings: { ...settings.ai_settings, model: e.target.value },
                    })
                  }
                  placeholder={settings.ai_settings.provider === 'ollama' ? 'qwen3.5:9b-q4_K_M' : 'gpt-4o-mini'}
                />
                {settings.ai_settings.provider === 'ollama' && (
                  <div className={styles.aiModelPresets} aria-label="Sohbet modeli önerileri">
                    {AI_CHAT_MODEL_PRESETS.map((preset) => (
                      <button
                        key={preset.model}
                        type="button"
                        className={`${styles.aiModelPreset} ${settings.ai_settings.model === preset.model ? styles.aiModelPresetActive : ''}`}
                        onClick={() => void updateSettings({ ai_settings: { ...settings.ai_settings, model: preset.model } })}
                        title={`ollama pull ${preset.model}`}
                      >
                        <span>{preset.label}</span><small>{preset.detail}</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {settings.ai_settings.provider === 'ollama' && (
              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>Hızlı işlemler modeli</span>
                  <span className={styles.description}>Görev taslakları, not bölme ve haftalık özetler bu modelle çalışır.</span>
                </div>
                <div className={styles.aiModelControls}>
                  <input
                    type="text"
                    aria-label="AI hızlı işlemler modeli"
                    className={styles.textInput}
                    value={settings.ai_settings.quick_model || 'qwen3.5:4b'}
                    onChange={(e) => void updateSettings({ ai_settings: { ...settings.ai_settings, quick_model: e.target.value } })}
                    placeholder="qwen3.5:4b"
                  />
                  <div className={styles.aiModelHint}>Düşünme modu kapalıyken sohbet ve hızlı işlemler bu modeli kullanır: <button type="button" onClick={() => void updateSettings({ ai_settings: { ...settings.ai_settings, quick_model: 'qwen3.5:4b' } })}>Qwen3.5 4B · 3,3–4 GB</button></div>
                </div>
              </div>
            )}

            {settings.ai_settings.provider === 'ollama' && (
              <>
                <div className={styles.aiRuntimeCard}>
                  <div className={styles.aiRuntimeHeader}>
                    <div>
                      <strong>Yerel model bağlantısı</strong>
                      <span>Kontrol yalnızca seçili localhost Ollama adresine istek gönderir.</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<RefreshCw size={14} className={checkingOllama ? styles.aiSpin : ''} />}
                      onClick={checkOllama}
                      disabled={checkingOllama}
                    >
                      {checkingOllama ? 'Kontrol ediliyor' : 'Bağlantıyı kontrol et'}
                    </Button>
                  </div>
                  {ollamaStatus && (
                    <div
                      className={`${styles.aiRuntimeResult} ${
                        ollamaStatus.available && ollamaStatus.model_installed
                          ? styles.aiRuntimeReady
                          : styles.aiRuntimeWarning
                      }`}
                    >
                      <span>
                        {ollamaStatus.available
                          ? ollamaStatus.model_installed
                            ? `${settings.ai_settings.model} hazır · ${ollamaStatus.models.length} model bulundu`
                            : `Ollama çalışıyor · ${settings.ai_settings.model} kurulu değil`
                          : ollamaStatus.error || 'Ollama çalışmıyor'}
                      </span>
                      {ollamaStatus.available && !ollamaStatus.model_installed && (
                        <code>ollama pull {settings.ai_settings.model}</code>
                      )}
                      {ollamaStatus.available && (
                        <span>
                          {ollamaStatus.embedding_model_installed
                            ? `${settings.ai_settings.embedding_model || 'bge-m3'} anlamsal arama için hazır`
                            : `${settings.ai_settings.embedding_model || 'bge-m3'} arama modeli kurulu değil`}
                        </span>
                      )}
                      {ollamaStatus.available && settings.ai_settings.provider === 'ollama' && (
                        <span>
                          {(settings.ai_settings.quick_model || 'qwen3.5:4b') === settings.ai_settings.model
                            ? 'Hızlı işlemler ana sohbet modeliyle çalışıyor.'
                            : ollamaStatus.models.includes(settings.ai_settings.quick_model || 'qwen3.5:4b')
                              ? `${settings.ai_settings.quick_model || 'qwen3.5:4b'} hızlı işlemler için hazır`
                              : `Hızlı işlemler modeli ${settings.ai_settings.quick_model || 'qwen3.5:4b'} kurulu değil`}
                        </span>
                      )}
                      {ollamaStatus.available && settings.ai_settings.provider === 'ollama'
                        && (settings.ai_settings.quick_model || 'qwen3.5:4b') !== settings.ai_settings.model
                        && !ollamaStatus.models.includes(settings.ai_settings.quick_model || 'qwen3.5:4b') && (
                          <code>ollama pull {settings.ai_settings.quick_model || 'qwen3.5:4b'}</code>
                        )}
                      {ollamaStatus.available && !ollamaStatus.embedding_model_installed && (
                        <code>ollama pull {settings.ai_settings.embedding_model || 'bge-m3'}</code>
                      )}
                    </div>
                  )}
                  {!ollamaStatus && (
                    <div className={styles.aiRuntimeHint}>
                      Modellerden biri eksikse <code>ollama pull {settings.ai_settings.model}</code>, hızlı işlemler için <code>ollama pull {settings.ai_settings.quick_model || 'qwen3.5:4b'}</code> ve RAG için <code>ollama pull {settings.ai_settings.embedding_model || 'bge-m3'}</code> çalıştır.
                    </div>
                  )}
                </div>

                <div className={styles.row}>
                  <div className={styles.labelCol}>
                    <span className={styles.label}>Düşünme modu</span>
                    <span className={styles.description}>
                      Açıkken {settings.ai_settings.model} ana modeli düşünme seçeneğiyle kullanılır. Kapalıyken sohbet {settings.ai_settings.quick_model?.trim() || 'qwen3.5:4b'} hızlı modeline geçer; yanıt bitince VRAM’den boşaltılır.
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`${styles.toggleSwitch} ${
                      (settings.ai_settings.thinking_enabled ?? true) ? styles.toggleSwitchChecked : ''
                    }`}
                    aria-pressed={settings.ai_settings.thinking_enabled ?? true}
                    aria-label="Model düşünme modunu aç veya kapat"
                    onClick={() =>
                      updateSettings({
                        ai_settings: {
                          ...settings.ai_settings,
                          thinking_enabled: !(settings.ai_settings.thinking_enabled ?? true),
                        },
                      })
                    }
                  >
                    <div className={styles.toggleThumb} />
                  </button>
                </div>

                <div className={styles.row}>
                  <div className={styles.labelCol}>
                    <span className={styles.label}>Bağlam boyutu</span>
                    <span className={styles.description}>
                      Sohbet belleği ve RAG kaynakları için Ollama’nın kullanacağı üst sınır.
                    </span>
                  </div>
                  <ModernSelect
                    ariaLabel="AI bağlam boyutu"
                    value={String(settings.ai_settings.context_window ?? 8192)}
                    onChange={(val) =>
                      updateSettings({
                        ai_settings: {
                          ...settings.ai_settings,
                          context_window: Number(val),
                        },
                      })
                    }
                    options={[
                      { value: '4096', label: '4K · Daha az VRAM' },
                      { value: '8192', label: '8K · Önerilen' },
                      { value: '16384', label: '16K · Daha uzun sohbet' },
                    ]}
                  />
                </div>

              </>
            )}

            <AiIndexScopeSettings
              aiSettings={settings.ai_settings}
              ollamaStatus={ollamaStatus}
              checkingOllama={checkingOllama}
              onCheckOllama={() => void checkOllama()}
              onUpdate={(updates) => {
                void updateSettings({ ai_settings: { ...settings.ai_settings, ...updates } })
                  .then(() => window.dispatchEvent(new Event('dali:ai-index-settings-changed')));
              }}
            />

            {settings.ai_settings.provider === 'openai_compatible' && (
              <div className={styles.row}>
                <div className={styles.labelCol}>
                  <span className={styles.label}>API Anahtarı (Opsiyonel)</span>
                  <span className={styles.description}>
                    Yalnızca yerel veritabanınızda saklanır ve seçtiğiniz uç noktaya iletilir. Dali kaynaklarını aramak için yerel Ollama bağlantısı da kullanılır.
                  </span>
                </div>
                <input
                  type="password"
                  aria-label="AI API Anahtarı"
                  className={styles.textInput}
                  value={settings.ai_settings.api_key || ''}
                  onChange={(e) =>
                    updateSettings({
                      ai_settings: { ...settings.ai_settings, api_key: e.target.value },
                    })
                  }
                  placeholder="sk-..."
                />
              </div>
            )}
          </>
        )}
      </section>
      )}

      {/* Veri Yönetimi & Yedekleme */}
      {activeCategory === 'security' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <HardDrive size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Veri Yönetimi ve Yedekleme
            </h2>
            <span className={styles.sectionHeaderSub}>
              JSON / AES-256 şifreli yedekleme ve yerel SQLite anlık görüntüleri.
            </span>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.labelCol}>
            <span className={styles.label}>Yedekleme ve Geri Yükleme</span>
            <span className={styles.description}>
              Düz JSON yedeği API anahtarını ve PIN özetini içermez; AES-256 parolalı .dalibackup yedeği tüm ayarları korur.
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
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
              onClick={() => {
                setEncryptPass('');
                setEncryptPassConfirm('');
                setIsEncryptModalOpen(true);
              }}
              title="AES-GCM parolalı .dalibackup yedeği oluştur"
            >
              <KeyRound size={14} />
              <span>Şifreli .dalibackup</span>
            </button>
            <button
              type="button"
              className={styles.actionButtonOutline}
              onClick={() => fileInputRef.current?.click()}
              title="JSON veya şifreli .dalibackup yedeğinden geri yükle"
            >
              <Upload size={14} />
              <span>İçe Aktar</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.dalibackup"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>
        </div>

        {isTauri() && (
          <div style={{ marginTop: 8 }}>
            <div className={styles.row}>
              <div className={styles.labelCol}>
                <span className={styles.label}>7 Günlük Yerel SQLite Snapshotlar</span>
                <span className={styles.description}>
                  Uygulama başlangıcında günlük otomatik anlık kopya alınır; en güncel 7 kopya saklanır.
                </span>
              </div>
              <button
                type="button"
                className={styles.actionButtonOutline}
                onClick={handleCreateSnapshotNow}
                disabled={snapshotsLoading}
              >
                <HardDrive size={14} />
                <span>Şimdi Snapshot Al</span>
              </button>
            </div>

            {snapshots.length > 0 && (
              <div className={styles.snapshotList}>
                {snapshots.map((snap) => (
                  <div key={snap.filename} className={styles.snapshotItem}>
                    <div className={styles.snapshotMeta}>
                      <span className={styles.snapshotName}>{snap.filename}</span>
                      <span className={styles.snapshotSub}>
                        {Math.max(1, Math.round(snap.size_bytes / 1024))} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.actionButtonOutline}
                      onClick={() => handleRestoreSnapshot(snap.filename)}
                    >
                      <RotateCcw size={13} />
                      <span>Geri Yükle</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Hakkında & Otomatik Güncelleme */}
      {activeCategory === 'system' && (
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionIcon}>
            <RefreshCw size={17} />
          </span>
          <div className={styles.sectionHeaderText}>
            <h2 className={styles.sectionTitle} style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Dali Hakkında ve Güncellemeler
            </h2>
            <span className={styles.sectionHeaderSub}>
              Sürüm bilgileri ve GitHub Releases üzerinden otomatik güncelleme.
            </span>
          </div>
        </div>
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
      )}
        </div>
      </div>

      <Modal
        isOpen={isEncryptModalOpen}
        onClose={() => setIsEncryptModalOpen(false)}
        title="Şifreli .dalibackup Yedeği"
        subtitle="AES-256-GCM ile şifrelenmiş yerel yedek dosyası oluşturun. Parolanızı unutmayın."
        size="sm"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setIsEncryptModalOpen(false)}>
              Vazgeç
            </Button>
            <Button
              type="submit"
              form="encrypt-backup-form"
              variant="primary"
              disabled={cryptoBusy}
            >
              {cryptoBusy ? 'Şifreleniyor...' : 'Şifreli Yedek İndir'}
            </Button>
          </>
        }
      >
        <form id="encrypt-backup-form" onSubmit={handleEncryptedExport} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className={styles.modalField}>
            <label className={styles.label} htmlFor="enc-pass">Yedek Parolası</label>
            <input
              id="enc-pass"
              type="password"
              required
              minLength={4}
              value={encryptPass}
              onChange={(e) => setEncryptPass(e.target.value)}
              placeholder="En az 4 karakter"
              className={styles.modalInput}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.label} htmlFor="enc-pass-confirm">Parolayı Doğrula</label>
            <input
              id="enc-pass-confirm"
              type="password"
              required
              minLength={4}
              value={encryptPassConfirm}
              onChange={(e) => setEncryptPassConfirm(e.target.value)}
              placeholder="Parolayı tekrar girin"
              className={styles.modalInput}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={pendingEncryptedImport !== null}
        onClose={() => setPendingEncryptedImport(null)}
        title="Şifreli Yedek Parolası"
        subtitle=".dalibackup dosyasını çözmek için oluştururken belirlediğiniz parolayı girin."
        size="sm"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setPendingEncryptedImport(null)}>
              Vazgeç
            </Button>
            <Button
              type="submit"
              form="decrypt-backup-form"
              variant="primary"
              disabled={cryptoBusy}
            >
              {cryptoBusy ? 'Çözülüyor...' : 'Yedeği Geri Yükle'}
            </Button>
          </>
        }
      >
        <form id="decrypt-backup-form" onSubmit={handleConfirmDecryptImport}>
          <div className={styles.modalField}>
            <label className={styles.label} htmlFor="dec-pass">Yedek Parolası</label>
            <input
              id="dec-pass"
              type="password"
              required
              autoFocus
              value={decryptPass}
              onChange={(e) => setDecryptPass(e.target.value)}
              placeholder="Parolanızı girin"
              className={styles.modalInput}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
