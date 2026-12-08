import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';
import {
  BrowserProfileInfo,
  WorkspaceBrowserKind,
  WorkspacePack,
  WorkspacePackItem,
} from '../../types/workspacePack';
import { DaliNote } from '../../types/note';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import {
  launchSingleWorkspaceItem,
  listBrowserProfiles,
  pickWorkspaceFiles,
  pickWorkspaceFolder,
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

function basenameFromPath(fullPath: string): string {
  const normalized = fullPath.replace(/[\\/]+$/, '');
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || fullPath;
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

  const [name, setName] = useState(defaultName);
  const [profileValue, setProfileValue] = useState('default');
  const [items, setItems] = useState<WorkspacePackItem[]>([]);
  const [autoOpenFocus, setAutoOpenFocus] = useState(false);

  // Adders
  const [addPanel, setAddPanel] = useState<'none' | 'url' | 'note' | 'manual_path'>('none');
  const [urlLabel, setUrlLabel] = useState('');
  const [urlTarget, setUrlTarget] = useState('');
  const [urlProfileOverride, setUrlProfileOverride] = useState('__inherit__');
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [manualPathKind, setManualPathKind] = useState<'folder' | 'file'>('folder');
  const [manualPathLabel, setManualPathLabel] = useState('');
  const [manualPathTarget, setManualPathTarget] = useState('');

  const availableNotes = useMemo<DaliNote[]>(() => {
    if (!isOpen) return [];
    try {
      const raw = localStorage.getItem('dali_notes_collection');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setName(existingPack?.name || `${defaultName} · Çalışma Paketi`);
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
    setSelectedNoteId(availableNotes[0]?.id || '');

    setLoadingProfiles(true);
    listBrowserProfiles()
      .then((list) => setProfiles(list))
      .finally(() => setLoadingProfiles(false));
  }, [isOpen, existingPack, defaultName]);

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

    setItems((prev) => [
      ...prev,
      {
        id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'url',
        label: derivedLabel,
        target: normalized,
        browser: override.browser,
        profile_dir: override.dir,
        profile_label: override.label,
      },
    ]);
    setUrlLabel('');
    setUrlTarget('');
    setUrlProfileOverride('__inherit__');
    setAddPanel('none');
  };

  const handlePickFolder = async () => {
    const picked = await pickWorkspaceFolder();
    if (!picked) return;
    setItems((prev) => [
      ...prev,
      {
        id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'folder',
        label: basenameFromPath(picked),
        target: picked,
      },
    ]);
  };

  const handlePickFiles = async () => {
    const picked = await pickWorkspaceFiles();
    if (!picked || picked.length === 0) return;
    setItems((prev) => [
      ...prev,
      ...picked.map((filePath, idx) => ({
        id: `wpi-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'file' as const,
        label: basenameFromPath(filePath),
        target: filePath,
      })),
    ]);
  };

  const handleAddNote = () => {
    const note = availableNotes.find((n) => n.id === selectedNoteId);
    if (!note) return;
    if (items.some((i) => i.kind === 'dali_note' && i.target === note.id)) {
      onFeedback?.('Bu Dali notu pakette zaten mevcut.');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'dali_note',
        label: note.title || 'Başlıksız Not',
        target: note.id,
      },
    ]);
    setAddPanel('none');
  };

  const handleAddManualPath = (e: React.FormEvent) => {
    e.preventDefault();
    const target = manualPathTarget.trim();
    if (!target) return;
    setItems((prev) => [
      ...prev,
      {
        id: `wpi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: manualPathKind,
        label: manualPathLabel.trim() || basenameFromPath(target),
        target,
      },
    ]);
    setManualPathLabel('');
    setManualPathTarget('');
    setAddPanel('none');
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
              <Button type="button" variant="ghost" size="sm" icon={<Trash2 size={13} />} onClick={handleDeletePack}>
                Paketi Sil
              </Button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button type="button" variant="primary" icon={<Rocket size={13} />} onClick={handleSave} disabled={items.length === 0}>
              Paketi Kaydet ({items.length} öğe)
            </Button>
          </div>
        </div>
      }
    >
      <div className={styles.modalBody}>
        {/* Pack Name & Default Chrome/Edge Business Profile */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>Paket Kimliği & Tarayıcı Oturumu (Chrome / Edge Profili)</span>
            <Compass size={15} style={{ color: 'var(--accent)' }} />
          </div>
          <span className={styles.sectionHint}>
            Bu işletme/proje için kullandığın Google Chrome veya Edge profilini seç — "İşe Başla" dediğinde tüm web portalları doğrudan o oturumun sekmelerinde açılır!
          </span>
          <div className={styles.row}>
            <input
              type="text"
              className={styles.input}
              placeholder="Paket adı (ör. Acme Aylık İşler)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div style={{ flex: 1.2, minWidth: 230 }}>
              <ModernSelect
                fullWidth
                ariaLabel="Tarayıcı profili"
                value={profileValue}
                onChange={setProfileValue}
                options={profileOptions}
              />
            </div>
          </div>
          {loadingProfiles && (
            <span className={styles.sectionHint}>Bilgisayarındaki Chrome/Edge kullanıcı profilleri taranıyor...</span>
          )}
          {!loadingProfiles && profiles.length > 0 && (
            <span className={styles.sectionHint}>
              ✓ {profiles.length} adet yerel tarayıcı profili otomatik algılandı.
            </span>
          )}
        </div>

        {/* Add Items Toolbar */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>Pakete Öğe Ekle ({items.length})</span>
          </div>
          <div className={styles.quickAddBar}>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'url' ? 'primary' : 'secondary'}
              icon={<Globe size={13} />}
              onClick={() => setAddPanel(addPanel === 'url' ? 'none' : 'url')}
            >
              Web Portalı / Link
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<FolderOpen size={13} />}
              onClick={() => void handlePickFolder()}
            >
              Yerel Klasör Seç
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<FileSpreadsheet size={13} />}
              onClick={() => void handlePickFiles()}
            >
              Dosya / Excel Seç
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'note' ? 'primary' : 'secondary'}
              icon={<FileText size={13} />}
              onClick={() => setAddPanel(addPanel === 'note' ? 'none' : 'note')}
            >
              Dali Notu Bağla
            </Button>
            <Button
              type="button"
              size="sm"
              variant={addPanel === 'manual_path' ? 'primary' : 'ghost'}
              icon={<Plus size={13} />}
              onClick={() => setAddPanel(addPanel === 'manual_path' ? 'none' : 'manual_path')}
            >
              Yol Yapıştır
            </Button>
          </div>

          {addPanel === 'url' && (
            <form onSubmit={handleAddUrl} className={styles.addPanel}>
              <div className={styles.row}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Başlık (ör. E-Fatura Portalı, Meta Business)"
                  value={urlLabel}
                  onChange={(e) => setUrlLabel(e.target.value)}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="https://portal.ornek.com"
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
                    ariaLabel="Bu link için tarayıcı profili"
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

          {addPanel === 'note' && (
            <div className={styles.addPanel}>
              {availableNotes.length === 0 ? (
                <span className={styles.sectionHint}>Henüz kayıtlı Dali notu yok.</span>
              ) : (
                <div className={styles.row}>
                  <div style={{ flex: 1 }}>
                    <ModernSelect
                      fullWidth
                      size="sm"
                      ariaLabel="Dali notu seç"
                      value={selectedNoteId}
                      onChange={setSelectedNoteId}
                      options={availableNotes.map((n) => ({
                        value: n.id,
                        label: `${n.title || 'Başlıksız Not'} (${n.dateStr})`,
                      }))}
                    />
                  </div>
                  <Button type="button" size="sm" variant="primary" icon={<Plus size={13} />} onClick={handleAddNote}>
                    Notu Bağla
                  </Button>
                </div>
              )}
            </div>
          )}

          {addPanel === 'manual_path' && (
            <form onSubmit={handleAddManualPath} className={styles.addPanel}>
              <div className={styles.row}>
                <ModernSelect
                  size="sm"
                  ariaLabel="Öğe türü"
                  value={manualPathKind}
                  onChange={(v) => setManualPathKind(v as 'folder' | 'file')}
                  options={[
                    { value: 'folder', label: 'Klasör' },
                    { value: 'file', label: 'Dosya' },
                  ]}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Etiket (opsiyonel)"
                  value={manualPathLabel}
                  onChange={(e) => setManualPathLabel(e.target.value)}
                />
                <input
                  type="text"
                  className={styles.input}
                  placeholder="C:\Musteriler\Acme\Rapor.xlsx"
                  value={manualPathTarget}
                  onChange={(e) => setManualPathTarget(e.target.value)}
                  required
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
              Henüz öğe eklenmedi. Yukarıdan kurum web portalını, yerel klasörü, Excel dosyasını veya Dali notunu ekle.
            </div>
          ) : (
            <div className={styles.itemList}>
              {items.map((item) => {
                const iconClass =
                  item.kind === 'folder'
                    ? `${styles.itemIcon} ${styles.itemIconFolder}`
                    : item.kind === 'file'
                      ? `${styles.itemIcon} ${styles.itemIconFile}`
                      : item.kind === 'dali_note'
                        ? `${styles.itemIcon} ${styles.itemIconNote}`
                        : styles.itemIcon;

                return (
                  <div key={item.id} className={styles.itemRow}>
                    <span className={iconClass}>
                      {item.kind === 'url' && <Globe size={14} />}
                      {item.kind === 'folder' && <FolderOpen size={14} />}
                      {item.kind === 'file' && <FileSpreadsheet size={14} />}
                      {item.kind === 'dali_note' && <FileText size={14} />}
                    </span>
                    <div className={styles.itemContent}>
                      <span className={styles.itemTitle}>{item.label}</span>
                      <span className={styles.itemTarget}>
                        {item.kind === 'dali_note' ? 'Dali Notu (uygulama içinde açılır)' : item.target}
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
                        title="Bu öğeyi test et"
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
          <span>"İşe Başla" dediğinde Dali Odak (Pomodoro) ekranını da bu proje/kurum için hazırla</span>
        </label>
      </div>
    </Modal>
  );
};
