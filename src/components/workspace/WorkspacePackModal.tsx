import React, { useEffect, useMemo, useState } from 'react';
import {
  AppWindow,
  ArrowDown,
  ArrowUp,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  LayoutGrid,
  NotebookPen,
  Plus,
  Rocket,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  BrowserProfileInfo,
  DALI_PACK_TABS,
  InstalledAppInfo,
  WorkspaceBrowserKind,
  WorkspacePack,
  WorkspacePackItem,
  WorkspacePackItemKind,
} from '../../types/workspacePack';
import { DaliNote } from '../../types/note';
import { persistCollection } from '../../services/storageBridge';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import {
  launchSingleWorkspaceItem,
  listBrowserProfiles,
  listInstalledApps,
  pickWorkspaceApps,
  pickWorkspaceFiles,
  pickWorkspaceFolder,
  pickWorkspacePcNotes,
} from '../../services/workspacePackService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ModernSelect } from '../ui/ModernSelect';
import styles from './WorkspacePackModal.module.css';

interface WorkspacePackModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingPack?: WorkspacePack | null;
  defaultName: string;
  projectId?: string | null;
  clientId?: string | null;
  onSaved: (pack: WorkspacePack) => void;
  onDeleted?: () => void;
  onFeedback?: (msg: string) => void;
}

const KIND_LABELS: Record<WorkspacePackItemKind, string> = {
  url: 'Web Link',
  app: 'Uygulama',
  folder: 'Klasör',
  file: 'Dosya',
  pc_note: 'PC Notu',
  dali_note: 'Dali Notu',
  dali_tab: 'Dali Ekranı',
  command: 'Komut / URI',
};

function basenameFromPath(fullPath: string): string {
  const normalized = fullPath.replace(/[\\/]+$/, '');
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || fullPath;
}

function stripExtension(name: string): string {
  return name.replace(/\.(lnk|exe|appref-ms|bat|cmd)$/i, '');
}

function encodeProfileChoice(browser: WorkspaceBrowserKind, dir?: string | null): string {
  if (browser === 'default') return 'default';
  return `${browser}::${dir || ''}`;
}

function decodeProfileChoice(
  value: string,
  profiles: BrowserProfileInfo[]
): { browser: WorkspaceBrowserKind; dir: string | null; label: string | null } {
  if (!value || value === 'default') {
    return { browser: 'default', dir: null, label: null };
  }
  const [browserRaw, ...rest] = value.split('::');
  const dir = rest.join('::') || null;
  const browser = (browserRaw === 'chrome' || browserRaw === 'edge' ? browserRaw : 'default') as WorkspaceBrowserKind;
  const match = profiles.find((p) => p.browser === browser && p.directory === (dir || ''));
  return {
    browser,
    dir,
    label: match?.display_label || (dir ? `${browser === 'chrome' ? 'Chrome' : 'Edge'} · ${dir}` : null),
  };
}

export const WorkspacePackModal: React.FC<WorkspacePackModalProps> = ({
  isOpen,
  onClose,
  existingPack,
  defaultName,
  projectId = null,
  clientId = null,
  onSaved,
  onDeleted,
  onFeedback,
}) => {
  const [profiles, setProfiles] = useState<BrowserProfileInfo[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appSearch, setAppSearch] = useState('');

  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState('');
  const [profileValue, setProfileValue] = useState('default');
  const [items, setItems] = useState<WorkspacePackItem[]>([]);
  const [autoOpenFocus, setAutoOpenFocus] = useState(false);

  // Adders
  const [addPanel, setAddPanel] = useState<
    'none' | 'url' | 'bulk_urls' | 'app' | 'dali_note' | 'dali_tab' | 'command'
  >('none');

  // URL state
  const [urlLabel, setUrlLabel] = useState('');
  const [urlTarget, setUrlTarget] = useState('');
  const [urlProfileOverride, setUrlProfileOverride] = useState('__inherit__');
  const [bulkUrlsText, setBulkUrlsText] = useState('');
  const [bulkProfileOverride, setBulkProfileOverride] = useState('__inherit__');

  // App args state
  const [manualAppPath, setManualAppPath] = useState('');
  const [manualAppLabel, setManualAppLabel] = useState('');
  const [manualAppArgs, setManualAppArgs] = useState('');

  // Dali note / quick note state
  const [notesList, setNotesList] = useState<DaliNote[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [quickNoteTitle, setQuickNoteTitle] = useState('');

  // Dali tab & custom command state
  const [selectedDaliTab, setSelectedDaliTab] = useState(DALI_PACK_TABS[0].id);
  const [cmdLabel, setCmdLabel] = useState('');
  const [cmdTarget, setCmdTarget] = useState('');
  const [cmdArgs, setCmdArgs] = useState('');

  const loadNotes = () => {
    try {
      const raw = localStorage.getItem('dali_notes_collection');
      const parsed = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(parsed) ? (parsed as DaliNote[]) : [];
      setNotesList(list);
      if (list.length > 0) setSelectedNoteId(list[0].id);
    } catch {
      setNotesList([]);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setName(existingPack?.name || `${defaultName} · Çalışma Paketi`);
    setDescription(existingPack?.description || '');
    setProfileValue(
      encodeProfileChoice(
        existingPack?.default_browser || 'default',
        existingPack?.default_profile_dir
      )
    );
    setItems(existingPack?.items ? [...existingPack.items] : []);
    setAutoOpenFocus(Boolean(existingPack?.auto_open_focus));
    setAddPanel('none');
    setUrlLabel('');
    setUrlTarget('');
    setUrlProfileOverride('__inherit__');
    setBulkUrlsText('');
    setBulkProfileOverride('__inherit__');
    setAppSearch('');
    setManualAppPath('');
    setManualAppLabel('');
    setManualAppArgs('');
    setQuickNoteTitle('');
    setCmdLabel('');
    setCmdTarget('');
    setCmdArgs('');
    loadNotes();

    setLoadingProfiles(true);
    listBrowserProfiles()
      .then((list) => setProfiles(list))
      .finally(() => setLoadingProfiles(false));
  }, [isOpen, existingPack, defaultName]);

  // Lazy load installed Windows apps when user opens the App panel
  useEffect(() => {
    if (!isOpen || addPanel !== 'app' || installedApps.length > 0) return;
    setLoadingApps(true);
    listInstalledApps()
      .then((list) => setInstalledApps(list))
      .finally(() => setLoadingApps(false));
  }, [isOpen, addPanel, installedApps.length]);

  const profileOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: 'default', label: 'Varsayılan Sistem Tarayıcısı' },
    ];
    for (const p of profiles) {
      opts.push({
        value: encodeProfileChoice(p.browser, p.directory),
        label: p.display_label,
      });
    }
    if (
      profileValue !== 'default' &&
      !opts.some((o) => o.value === profileValue) &&
      existingPack?.default_profile_label
    ) {
      opts.push({ value: profileValue, label: existingPack.default_profile_label });
    }
    return opts;
  }, [profiles, profileValue, existingPack]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLocaleLowerCase('tr');
    if (!q) return installedApps.slice(0, 36);
    return installedApps
      .filter((a) => a.name.toLocaleLowerCase('tr').includes(q))
      .slice(0, 36);
  }, [installedApps, appSearch]);

  const appendItem = (item: Omit<WorkspacePackItem, 'id'>) => {
    setItems((prev) => [
      ...prev,
      {
        ...item,
        enabled: item.enabled ?? true,
        id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    ]);
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = urlTarget.trim();
    if (!rawUrl) return;
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let derivedLabel = urlLabel.trim();
    if (!derivedLabel) {
      try {
        derivedLabel = new URL(normalized).hostname.replace(/^www\./, '');
      } catch {
        derivedLabel = rawUrl;
      }
    }

    const override =
      urlProfileOverride === '__inherit__'
        ? { browser: null, dir: null, label: null }
        : decodeProfileChoice(urlProfileOverride, profiles);

    appendItem({
      kind: 'url',
      label: derivedLabel,
      target: normalized,
      browser: override.browser,
      profile_dir: override.dir,
      profile_label: override.label,
    });
    setUrlLabel('');
    setUrlTarget('');
    setUrlProfileOverride('__inherit__');
    setAddPanel('none');
  };

  const handleAddBulkUrls = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkUrlsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const override =
      bulkProfileOverride === '__inherit__'
        ? { browser: null, dir: null, label: null }
        : decodeProfileChoice(bulkProfileOverride, profiles);

    for (const line of lines) {
      const normalized = /^https?:\/\//i.test(line) ? line : `https://${line}`;
      let label = line;
      try {
        label = new URL(normalized).hostname.replace(/^www\./, '');
      } catch {
        // keep raw
      }
      appendItem({
        kind: 'url',
        label,
        target: normalized,
        browser: override.browser,
        profile_dir: override.dir,
        profile_label: override.label,
      });
    }
    setBulkUrlsText('');
    setAddPanel('none');
  };

  const handlePickAppsFromDisk = async () => {
    const picked = await pickWorkspaceApps();
    for (const appPath of picked) {
      appendItem({
        kind: 'app',
        label: stripExtension(basenameFromPath(appPath)),
        target: appPath,
      });
    }
  };

  const handleAddManualApp = (e: React.FormEvent) => {
    e.preventDefault();
    const target = manualAppPath.trim();
    if (!target) return;
    appendItem({
      kind: 'app',
      label: manualAppLabel.trim() || stripExtension(basenameFromPath(target)),
      target,
      args: manualAppArgs.trim() || null,
    });
    setManualAppPath('');
    setManualAppLabel('');
    setManualAppArgs('');
    setAddPanel('none');
  };

  const handlePickFolder = async () => {
    const picked = await pickWorkspaceFolder();
    if (!picked) return;
    appendItem({
      kind: 'folder',
      label: basenameFromPath(picked),
      target: picked,
    });
  };

  const handlePickFiles = async () => {
    const picked = await pickWorkspaceFiles();
    for (const filePath of picked) {
      appendItem({
        kind: 'file',
        label: basenameFromPath(filePath),
        target: filePath,
      });
    }
  };

  const handlePickPcNotes = async () => {
    const picked = await pickWorkspacePcNotes();
    for (const notePath of picked) {
      appendItem({
        kind: 'pc_note',
        label: basenameFromPath(notePath),
        target: notePath,
      });
    }
  };

  const handleAddExistingDaliNote = () => {
    const note = notesList.find((n) => n.id === selectedNoteId);
    if (!note) return;
    if (items.some((i) => i.kind === 'dali_note' && i.target === note.id)) {
      onFeedback?.('Bu Dali notu pakette zaten mevcut.');
      return;
    }
    appendItem({
      kind: 'dali_note',
      label: note.title || 'Başlıksız Not',
      target: note.id,
    });
    setAddPanel('none');
  };

  const handleQuickCreateDaliNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickNoteTitle.trim();
    if (!title) return;
    const today = new Date().toISOString().split('T')[0];
    const newNote: DaliNote = {
      id: `note-${Date.now()}`,
      title,
      content: `# ${title}\n\n- [ ] `,
      dateStr: today,
      updatedAt: Date.now(),
      project_id: projectId || null,
      client_id: clientId || null,
    };
    const nextNotes = [newNote, ...notesList];
    persistCollection('dali_notes_collection', nextNotes);
    setNotesList(nextNotes);
    appendItem({
      kind: 'dali_note',
      label: newNote.title,
      target: newNote.id,
    });
    setQuickNoteTitle('');
    setAddPanel('none');
    onFeedback?.(`"${title}" adlı Dali notu oluşturuldu ve pakete bağlandı.`);
  };

  const handleAddDaliTab = () => {
    const tab = DALI_PACK_TABS.find((t) => t.id === selectedDaliTab);
    if (!tab) return;
    appendItem({
      kind: 'dali_tab',
      label: tab.label,
      target: tab.id,
    });
    setAddPanel('none');
  };

  const handleAddCustomCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const target = cmdTarget.trim();
    if (!target) return;
    appendItem({
      kind: 'command',
      label: cmdLabel.trim() || target,
      target,
      args: cmdArgs.trim() || null,
    });
    setCmdLabel('');
    setCmdTarget('');
    setCmdArgs('');
    setAddPanel('none');
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleToggleItemEnabled = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, enabled: item.enabled === false ? true : false } : item
      )
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const buildCurrentPackDraft = (): WorkspacePack => {
    const decoded = decodeProfileChoice(profileValue, profiles);
    const now = new Date().toISOString();
    return {
      id: existingPack?.id || 'draft',
      name: name.trim() || `${defaultName} · Çalışma Paketi`,
      description: description.trim() || null,
      project_id: existingPack?.project_id ?? projectId,
      client_id: existingPack?.client_id ?? clientId,
      default_browser: decoded.browser,
      default_profile_dir: decoded.dir,
      default_profile_label: decoded.label,
      items,
      auto_open_focus: autoOpenFocus,
      created_at: existingPack?.created_at || now,
      updated_at: now,
    };
  };

  const handleSave = () => {
    const decoded = decodeProfileChoice(profileValue, profiles);
    const saved = localWorkspacePackRepository.upsertPack({
      id: existingPack?.id,
      name: name.trim() || `${defaultName} · Çalışma Paketi`,
      description: description.trim() || null,
      project_id: existingPack?.project_id ?? projectId,
      client_id: existingPack?.client_id ?? clientId,
      default_browser: decoded.browser,
      default_profile_dir: decoded.dir,
      default_profile_label: decoded.label,
      items,
      auto_open_focus: autoOpenFocus,
    });
    onSaved(saved);
    onClose();
  };

  const handleDeletePack = () => {
    if (!existingPack) return;
    localWorkspacePackRepository.deletePack(existingPack.id);
    onDeleted?.();
    onClose();
  };

  const renderItemIcon = (kind: WorkspacePackItemKind) => {
    switch (kind) {
      case 'url':
        return <Globe size={14} />;
      case 'app':
        return <AppWindow size={14} />;
      case 'folder':
        return <FolderOpen size={14} />;
      case 'file':
        return <FileSpreadsheet size={14} />;
      case 'pc_note':
        return <NotebookPen size={14} />;
      case 'dali_note':
        return <FileText size={14} />;
      case 'dali_tab':
        return <LayoutGrid size={14} />;
      case 'command':
        return <Terminal size={14} />;
    }
  };

  const getIconClass = (kind: WorkspacePackItemKind) => {
    switch (kind) {
      case 'app':
        return `${styles.itemIcon} ${styles.itemIconApp}`;
      case 'folder':
        return `${styles.itemIcon} ${styles.itemIconFolder}`;
      case 'file':
        return `${styles.itemIcon} ${styles.itemIconFile}`;
      case 'pc_note':
        return `${styles.itemIcon} ${styles.itemIconPcNote}`;
      case 'dali_note':
        return `${styles.itemIcon} ${styles.itemIconNote}`;
      case 'dali_tab':
        return `${styles.itemIcon} ${styles.itemIconTab}`;
      case 'command':
        return `${styles.itemIcon} ${styles.itemIconCmd}`;
      default:
        return styles.itemIcon;
    }
  };

  const activeItemsCount = items.filter((i) => i.enabled !== false).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={existingPack ? 'Çalışma Paketini Düzenle' : 'Yeni Çalışma Paketi Oluştur'}
      size="lg"
      footer={
        <div className={styles.footerBar}>
          <div>
            {existingPack && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<Trash2 size={13} />}
                onClick={handleDeletePack}
              >
                Paketi Sil
              </Button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button
              type="button"
              variant="primary"
              icon={<Rocket size={13} />}
              onClick={handleSave}
              disabled={items.length === 0}
            >
              Paketi Kaydet ({activeItemsCount}/{items.length} aktif)
            </Button>
          </div>
        </div>
      }
    >
      <div className={styles.modalBody}>
        {/* Pack Identity & Default Browser Profile */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>Paket Bilgisi & Varsayılan Chrome / Edge Oturumu</span>
            <Compass size={15} style={{ color: 'var(--accent)' }} />
          </div>
          <span className={styles.sectionHint}>
            Web linkleri varsayılan olarak seçtiğin Google Chrome / Edge profiliyle açılır. İstersen her linke ayrı bir Chrome kullanıcısı da atayabilirsin!
          </span>
          <div className={styles.row}>
            <input
              type="text"
              className={styles.input}
              placeholder="Paket adı (ör. Sabah Kontrolü, Ay Sonu Fatura)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div style={{ flex: 1.25, minWidth: 235 }}>
              <ModernSelect
                fullWidth
                ariaLabel="Tarayıcı profili"
                value={profileValue}
                onChange={setProfileValue}
                options={profileOptions}
              />
            </div>
          </div>
          <input
            type="text"
            className={styles.input}
            placeholder="Kısa açıklama (opsiyonel — ör. Müşteri portalı + Muhasebe Excel + Photoshop)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {loadingProfiles ? (
            <span className={styles.sectionHint}>Chrome/Edge kullanıcı profilleri taranıyor...</span>
          ) : profiles.length > 0 ? (
            <span className={styles.sectionHint}>
              ✓ {profiles.length} adet yerel Chrome/Edge profili otomatik algılandı.
            </span>
          ) : null}
        </div>

        {/* Comprehensive Item Adder */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>Pakete İstediğin Öğeleri Ekle ({items.length})</span>
          </div>

          <div className={styles.quickAddBar}>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'url' ? 'primary' : 'secondary'}
              icon={<Globe size={13} />}
              onClick={() => setAddPanel(addPanel === 'url' ? 'none' : 'url')}
            >
              Web Linki
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'bulk_urls' ? 'primary' : 'secondary'}
              icon={<Globe size={13} />}
              onClick={() => setAddPanel(addPanel === 'bulk_urls' ? 'none' : 'bulk_urls')}
            >
              Çoklu Link
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'app' ? 'primary' : 'secondary'}
              icon={<AppWindow size={13} />}
              onClick={() => setAddPanel(addPanel === 'app' ? 'none' : 'app')}
            >
              Uygulama
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<NotebookPen size={13} />}
              onClick={() => void handlePickPcNotes()}
            >
              PC Notu Seç
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'dali_note' ? 'primary' : 'secondary'}
              icon={<FileText size={13} />}
              onClick={() => setAddPanel(addPanel === 'dali_note' ? 'none' : 'dali_note')}
            >
              Dali Notu
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<FolderOpen size={13} />}
              onClick={() => void handlePickFolder()}
            >
              Klasör
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<FileSpreadsheet size={13} />}
              onClick={() => void handlePickFiles()}
            >
              Dosya / Excel
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'dali_tab' ? 'primary' : 'secondary'}
              icon={<LayoutGrid size={13} />}
              onClick={() => setAddPanel(addPanel === 'dali_tab' ? 'none' : 'dali_tab')}
            >
              Dali Ekranı
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'command' ? 'primary' : 'ghost'}
              icon={<Terminal size={13} />}
              onClick={() => setAddPanel(addPanel === 'command' ? 'none' : 'command')}
            >
              URI / Komut
            </Button>
          </div>

          {/* 1. Single URL with optional custom Chrome/Edge profile */}
          {addPanel === 'url' && (
            <form onSubmit={handleAddUrl} className={styles.addPanel}>
              <div className={styles.row}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Başlık (ör. Meta Business, GİB Portal)"
                  value={urlLabel}
                  onChange={(e) => setUrlLabel(e.target.value)}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="https://..."
                  value={urlTarget}
                  onChange={(e) => setUrlTarget(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div className={styles.row}>
                <div style={{ flex: 1, minWidth: 210 }}>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Bu linkin Chrome profili"
                    value={urlProfileOverride}
                    onChange={setUrlProfileOverride}
                    options={[
                      { value: '__inherit__', label: 'Paketin varsayılan tarayıcı profilini kullan' },
                      ...profileOptions,
                    ]}
                  />
                </div>
                <Button type="submit" size="sm" variant="primary" icon={<Plus size={13} />}>
                  Linki Ekle
                </Button>
              </div>
            </form>
          )}

          {/* 2. Bulk URLs */}
          {addPanel === 'bulk_urls' && (
            <form onSubmit={handleAddBulkUrls} className={styles.addPanel}>
              <span className={styles.sectionHint}>
                Her satıra bir web adresi yapıştır — hepsi seçilen Chrome/Edge profilinde sekmeler halinde açılır:
              </span>
              <textarea
                className={styles.textarea}
                rows={4}
                placeholder={'https://business.facebook.com\nhttps://analytics.google.com\nhttps://drive.google.com'}
                value={bulkUrlsText}
                onChange={(e) => setBulkUrlsText(e.target.value)}
                autoFocus
              />
              <div className={styles.row}>
                <div style={{ flex: 1, minWidth: 210 }}>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Toplu link profili"
                    value={bulkProfileOverride}
                    onChange={setBulkProfileOverride}
                    options={[
                      { value: '__inherit__', label: 'Paketin varsayılan tarayıcı profilini kullan' },
                      ...profileOptions,
                    ]}
                  />
                </div>
                <Button type="submit" size="sm" variant="primary" icon={<Plus size={13} />}>
                  Tüm Linkleri Ekle
                </Button>
              </div>
            </form>
          )}

          {/* 3. Windows App Discovery & Manual EXE/LNK Picker */}
          {addPanel === 'app' && (
            <div className={styles.addPanel}>
              <div className={styles.row}>
                <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                  <Search size={13} style={{ position: 'absolute', left: 10, color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    className={styles.input}
                    style={{ paddingLeft: 30 }}
                    placeholder="Yüklü uygulamalarda ara (Excel, Photoshop, Notion, VS Code...)..."
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    autoFocus
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={<FolderOpen size={13} />}
                  onClick={() => void handlePickAppsFromDisk()}
                >
                  .exe / .lnk Gözat
                </Button>
              </div>

              {loadingApps ? (
                <span className={styles.sectionHint}>Windows Başlat Menüsü uygulamaları taranıyor...</span>
              ) : filteredApps.length > 0 ? (
                <div className={styles.appPickerList}>
                  {filteredApps.map((app) => (
                    <button
                      key={app.path}
                      type="button"
                      className={styles.appChip}
                      title={app.path}
                      onClick={() => {
                        appendItem({
                          kind: 'app',
                          label: app.name,
                          target: app.path,
                        });
                        onFeedback?.(`"${app.name}" pakete eklendi.`);
                      }}
                    >
                      <AppWindow size={13} style={{ color: '#a78bfa', flexShrink: 0 }} />
                      <span className={styles.appChipText}>{app.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <span className={styles.sectionHint}>Eşleşen uygulama bulunamadı — sağdan .exe seçebilir veya aşağıya yol yazabilirsin.</span>
              )}

              <form onSubmit={handleAddManualApp} className={styles.row} style={{ paddingTop: 4, borderTop: '1px dashed var(--glass-border)' }}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Uygulama adı"
                  value={manualAppLabel}
                  onChange={(e) => setManualAppLabel(e.target.value)}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Tam yol (ör. C:\...\app.exe)"
                  value={manualAppPath}
                  onChange={(e) => setManualAppPath(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Argüman (opsiyonel)"
                  value={manualAppArgs}
                  onChange={(e) => setManualAppArgs(e.target.value)}
                />
                <Button type="submit" size="sm" variant="primary" icon={<Plus size={13} />}>
                  Ekle
                </Button>
              </form>
            </div>
          )}

          {/* 4. Dali Note (existing OR quick-create) */}
          {addPanel === 'dali_note' && (
            <div className={styles.addPanel}>
              {notesList.length > 0 && (
                <div className={styles.row}>
                  <div style={{ flex: 1 }}>
                    <ModernSelect
                      fullWidth
                      size="sm"
                      ariaLabel="Dali notu seç"
                      value={selectedNoteId}
                      onChange={setSelectedNoteId}
                      options={notesList.map((n) => ({
                        value: n.id,
                        label: `${n.title || 'Başlıksız Not'} (${n.dateStr})`,
                      }))}
                    />
                  </div>
                  <Button type="button" size="sm" variant="primary" icon={<Plus size={13} />} onClick={handleAddExistingDaliNote}>
                    Mevcut Notu Bağla
                  </Button>
                </div>
              )}

              <form onSubmit={handleQuickCreateDaliNote} className={styles.row}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Veya yeni Dali notu oluştur (ör. Acme Aylık Kontrol Listesi)..."
                  value={quickNoteTitle}
                  onChange={(e) => setQuickNoteTitle(e.target.value)}
                />
                <Button type="submit" size="sm" variant="secondary" icon={<Plus size={13} />} disabled={!quickNoteTitle.trim()}>
                  Oluştur & Bağla
                </Button>
              </form>
            </div>
          )}

          {/* 5. Dali Tab / Module */}
          {addPanel === 'dali_tab' && (
            <div className={styles.addPanel}>
              <div className={styles.row}>
                <div style={{ flex: 1 }}>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Dali ekranı seç"
                    value={selectedDaliTab}
                    onChange={setSelectedDaliTab}
                    options={DALI_PACK_TABS.map((t) => ({ value: t.id, label: t.label }))}
                  />
                </div>
                <Button type="button" size="sm" variant="primary" icon={<Plus size={13} />} onClick={handleAddDaliTab}>
                  Ekranı Bağla
                </Button>
              </div>
            </div>
          )}

          {/* 6. Custom URI / Command */}
          {addPanel === 'command' && (
            <form onSubmit={handleAddCustomCommand} className={styles.addPanel}>
              <span className={styles.sectionHint}>
                Özel protokol URI'si (ör. <code>obsidian://open?vault=Is</code>, <code>vscode://file/C:/Proje</code>) veya herhangi bir dosya/komut hedefi ekleyebilirsin.
              </span>
              <div className={styles.row}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Başlık (ör. Obsidian Kasası)"
                  value={cmdLabel}
                  onChange={(e) => setCmdLabel(e.target.value)}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="obsidian://... veya hedef yol"
                  value={cmdTarget}
                  onChange={(e) => setCmdTarget(e.target.value)}
                  autoFocus
                  required
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Parametre (opsiyonel)"
                  value={cmdArgs}
                  onChange={(e) => setCmdArgs(e.target.value)}
                />
                <Button type="submit" size="sm" variant="primary" icon={<Plus size={13} />}>
                  Ekle
                </Button>
              </div>
            </form>
          )}

          {/* Configured Items List */}
          {items.length === 0 ? (
            <div className={styles.emptyItems}>
              Henüz öğe eklenmedi. Yukarıdan Chrome linki, masaüstü uygulaması, PC notu, Dali notu, klasör veya dosya ekleyebilirsin.
            </div>
          ) : (
            <div className={styles.itemList}>
              {items.map((item, idx) => {
                const isDisabled = item.enabled === false;
                return (
                  <div
                    key={item.id}
                    className={`${styles.itemRow} ${isDisabled ? styles.itemRowDisabled : ''}`}
                  >
                    <span className={getIconClass(item.kind)}>{renderItemIcon(item.kind)}</span>
                    <div className={styles.itemContent}>
                      <div className={styles.itemTitleRow}>
                        <span className={styles.itemKindTag}>{KIND_LABELS[item.kind]}</span>
                        <span className={styles.itemTitle}>{item.label}</span>
                      </div>
                      <span className={styles.itemTarget}>
                        {item.kind === 'dali_note'
                          ? 'Dali Notu (uygulama içinde açılır)'
                          : item.kind === 'dali_tab'
                            ? `Dali Sekmesi: ${item.target}`
                            : item.target}
                        {item.args ? ` · ${item.args}` : ''}
                      </span>
                      {item.kind === 'url' && item.profile_label && (
                        <span className={styles.itemMeta}>
                          <Compass size={10} /> {item.profile_label}
                        </span>
                      )}
                    </div>
                    <div className={styles.itemActions}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        title={isDisabled ? 'Pakette aktif et' : 'Geçici olarak devre dışı bırak'}
                        onClick={() => handleToggleItemEnabled(item.id)}
                      >
                        {isDisabled ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === 0}
                        title="Yukarı taşı"
                        onClick={() => handleMoveItem(idx, -1)}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === items.length - 1}
                        title="Aşağı taşı"
                        onClick={() => handleMoveItem(idx, 1)}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        title="Bu öğeyi tek başına test et"
                        onClick={() => void launchSingleWorkspaceItem(buildCurrentPackDraft(), item)}
                      >
                        <ExternalLink size={13} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        title="Paketten kaldır"
                        onClick={() => handleRemoveItem(item.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={autoOpenFocus}
            onChange={(e) => setAutoOpenFocus(e.target.checked)}
          />
          <span>"İşe Başla" dediğinde Dali Odak (Pomodoro) ekranını da otomatik aç</span>
        </label>
      </div>
    </Modal>
  );
};
