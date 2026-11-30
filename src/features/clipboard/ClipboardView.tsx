import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Check,
  Clipboard,
  Copy,
  Expand,
  FileText,
  Image as ImageIcon,
  ListPlus,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ClipboardEntry } from '../../types/clipboardCapture';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import styles from './ClipboardView.module.css';

interface ClipboardViewProps {
  compact?: boolean;
  onCloseWindow?: () => void;
  openEntryId?: string | null;
  onEntryOpened?: () => void;
}

type FilterKind = 'all' | 'text' | 'image' | 'pinned';

function formatRelativeTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ClipboardView: React.FC<ClipboardViewProps> = ({ compact = false, onCloseWindow, openEntryId, onEntryOpened }) => {
  const { addTask, todayStr, setFeedback } = useTasks();
  const [entries, setEntries] = useState<ClipboardEntry[]>([]);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [search, setSearch] = useState('');
  const [imageCache, setImageCache] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedEntry, setExpandedEntry] = useState<ClipboardEntry | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  const loadHistory = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const list = await invoke<ClipboardEntry[]>('get_clipboard_history');
      setEntries(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadHistory();
    if (!isTauri()) return;
    let unlistenUpdate: (() => void) | undefined;
    let unlistenOpen: (() => void) | undefined;
    listen('dali://clipboard-updated', () => {
      loadHistory();
    }).then((fn) => {
      unlistenUpdate = fn;
    });
    listen('dali://clipboard-opened', () => {
      loadHistory();
    }).then((fn) => {
      unlistenOpen = fn;
    });
    return () => {
      if (unlistenUpdate) unlistenUpdate();
      if (unlistenOpen) unlistenOpen();
    };
  }, [loadHistory]);

  // Load image thumbnails for visible image entries
  useEffect(() => {
    if (!isTauri()) return;
    for (const item of entries) {
      if (item.kind === 'image' && item.image_path && !imageCache[item.id]) {
        const path = item.image_path;
        const id = item.id;
        invoke<string>('get_clipboard_image_data', { path })
          .then((dataUrl) => {
            setImageCache((prev) => ({ ...prev, [id]: dataUrl }));
          })
          .catch(() => {});
      }
    }
  }, [entries, imageCache]);

  useEffect(() => {
    if (!openEntryId) return;
    const item = entries.find((entry) => entry.id === openEntryId);
    if (!item) return;
    setFilter('all');
    setSearch('');
    if (item.kind === 'image') {
      const src = imageCache[item.id];
      if (!src) return;
      setPreviewImage({ src, title: `Pano görseli (${item.width || '?'}×${item.height || '?'})` });
    } else {
      setExpandedEntry(item);
    }
    onEntryOpened?.();
  }, [openEntryId, entries, imageCache, onEntryOpened]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (filter === 'text' && e.kind !== 'text') return false;
        if (filter === 'image' && e.kind !== 'image') return false;
        if (filter === 'pinned' && !e.pinned) return false;
        if (q) {
          const hay = `${e.text || ''} ${e.preview}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [entries, filter, search]);

  const handleCopy = async (item: ClipboardEntry) => {
    if (!isTauri()) return;
    try {
      await invoke('copy_clipboard_entry', { id: item.id });
      setCopiedId(item.id);
      setFeedback('Panoya kopyalandı.');
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1400);
      if (compact && onCloseWindow) {
        window.setTimeout(() => onCloseWindow(), 220);
      }
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const handleTogglePin = async (id: string) => {
    if (!isTauri()) return;
    try {
      const updated = await invoke<ClipboardEntry[]>('toggle_pin_clipboard_entry', { id });
      setEntries(updated);
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    if (!isTauri()) return;
    try {
      const updated = await invoke<ClipboardEntry[]>('delete_clipboard_entry', { id });
      setEntries(updated);
    } catch {
      // ignore
    }
  };

  const handleClearUnpinned = async () => {
    if (!isTauri()) return;
    try {
      const updated = await invoke<ClipboardEntry[]>('clear_clipboard_history', { keepPinned: true });
      setEntries(updated);
      setFeedback('Sabitlenmemiş pano geçmişi temizlendi.');
    } catch {
      // ignore
    }
  };

  const handleConvertToTask = async (item: ClipboardEntry) => {
    if (!item.text) return;
    const firstLine = item.text.trim().split('\n')[0].slice(0, 120);
    await addTask({
      title: firstLine || 'Pano Görevi',
      notes: item.text.length > 120 ? item.text : null,
      scheduled_date: todayStr,
    });
    setFeedback('Bugünün görevlerine eklendi.');
  };

  return (
    <div className={`${styles.container} ${compact ? styles.compactContainer : ''}`}>
      {compact ? (
        <div className={styles.compactHeader} data-tauri-drag-region>
          <div className={styles.compactTitleRow}>
            <Clipboard size={16} className={styles.compactIcon} />
            <span className={styles.compactTitle}>Pano Geçmişi</span>
            <span className={styles.shortcutHint}>Ctrl+Shift+V</span>
          </div>
          {onCloseWindow && (
            <button type="button" className={styles.closeBtn} onClick={onCloseWindow} aria-label="Kapat">
              <X size={15} />
            </button>
          )}
        </div>
      ) : (
        <PageHeader
          title="Pano Geçmişi"
          subtitle="Kopyaladığın metinler ve görseller otomatik kaydedilir; uzun metinlerin özetini gör veya tek tıkla tekrar kopyala. (Kısayol: Ctrl+Shift+V)"
          icon={<Clipboard size={18} />}
          actions={
            entries.some((e) => !e.pinned) ? (
              <Button size="sm" variant="secondary" icon={<Trash2 size={13} />} onClick={handleClearUnpinned}>
                Geçmişi Temizle
              </Button>
            ) : null
          }
        />
      )}

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Pano geçmişinde ara..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus={compact}
          />
          {search && (
            <button type="button" className={styles.clearSearchBtn} onClick={() => setSearch('')}>
              <X size={13} />
            </button>
          )}
        </div>
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `Tümü (${entries.length})` },
            { value: 'text', label: 'Metin', icon: <FileText size={12} /> },
            { value: 'image', label: 'Görsel', icon: <ImageIcon size={12} /> },
            { value: 'pinned', label: 'Sabit', icon: <Pin size={12} /> },
          ]}
        />
      </div>

      {filteredEntries.length === 0 ? (
        <EmptyState
          icon={<Clipboard size={20} />}
          title={entries.length === 0 ? 'Pano geçmişi henüz boş' : 'Eşleşen öğe bulunamadı'}
          description="Bir metin veya ekran görüntüsü kopyaladığında burada otomatik olarak görünecektir."
        />
      ) : (
        <div className={styles.grid}>
          {filteredEntries.map((item) => {
            const isCopied = copiedId === item.id;
            const isLongText = item.kind === 'text' && (item.char_count > 180 || item.line_count > 3);
            const imgSrc = item.kind === 'image' ? imageCache[item.id] : undefined;

            return (
              <div
                key={item.id}
                className={`${styles.card} ${item.pinned ? styles.cardPinned : ''}`}
              >
                <div className={styles.cardTop}>
                  <div className={styles.cardBadges}>
                    <span className={styles.kindBadge}>
                      {item.kind === 'image' ? (
                        <>
                          <ImageIcon size={11} /> Görsel
                        </>
                      ) : (
                        <>
                          <FileText size={11} /> Metin
                        </>
                      )}
                    </span>
                    {item.kind === 'text' ? (
                      <span className={styles.metaText}>
                        {item.char_count} karakter · {item.line_count} satır
                      </span>
                    ) : (
                      item.width &&
                      item.height && (
                        <span className={styles.metaText}>
                          {item.width}×{item.height}
                        </span>
                      )
                    )}
                    <span className={styles.metaTime}>{formatRelativeTime(item.created_at)}</span>
                  </div>
                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className={`${styles.iconBtn} ${item.pinned ? styles.iconBtnPinned : ''}`}
                      onClick={() => handleTogglePin(item.id)}
                      title={item.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                    >
                      {item.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                    </button>
                    {!compact && item.kind === 'text' && (
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => handleConvertToTask(item)}
                        title="Bugüne görev olarak ekle"
                      >
                        <ListPlus size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => handleDelete(item.id)}
                      title="Sil"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {item.kind === 'text' ? (
                  <div className={styles.textPreview}>{item.preview}</div>
                ) : (
                  <button
                    type="button"
                    className={styles.imagePreviewBtn}
                    onClick={() =>
                      imgSrc &&
                      setPreviewImage({
                        src: imgSrc,
                        title: `Görsel (${item.width || '?'}×${item.height || '?'})`,
                      })
                    }
                  >
                    {imgSrc ? (
                      <img src={imgSrc} alt={item.preview} className={styles.imageThumb} />
                    ) : (
                      <div className={styles.imageLoading}>Görsel yükleniyor...</div>
                    )}
                  </button>
                )}

                <div className={styles.cardFooter}>
                  {isLongText && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Expand size={12} />}
                      onClick={() => setExpandedEntry(item)}
                    >
                      Tamamını Gör
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={isCopied ? 'secondary' : 'primary'}
                    icon={isCopied ? <Check size={12} /> : <Copy size={12} />}
                    onClick={() => handleCopy(item)}
                    style={{ marginLeft: 'auto' }}
                  >
                    {isCopied ? 'Kopyalandı' : 'Kopyala'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(expandedEntry)}
        onClose={() => setExpandedEntry(null)}
        title={`Tam Metin (${expandedEntry?.char_count || 0} karakter)`}
        size="lg"
      >
        {expandedEntry && (
          <div className={styles.expandedModalBody}>
            <pre className={styles.expandedPre}>{expandedEntry.text}</pre>
            <div className={styles.expandedFooter}>
              <Button
                size="sm"
                variant="secondary"
                icon={<ListPlus size={13} />}
                onClick={() => {
                  handleConvertToTask(expandedEntry);
                  setExpandedEntry(null);
                }}
              >
                Göreve Ekle
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Copy size={13} />}
                onClick={() => {
                  handleCopy(expandedEntry);
                  setExpandedEntry(null);
                }}
              >
                Panoya Kopyala
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.title || 'Görsel Önizleme'}
        size="lg"
      >
        {previewImage && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <img
              src={previewImage.src}
              alt={previewImage.title}
              style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 10 }}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};
