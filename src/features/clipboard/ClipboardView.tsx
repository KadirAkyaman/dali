import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Check,
  Clipboard,
  Coins,
  Copy,
  Expand,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Landmark,
  Link2,
  List,
  ListPlus,
  Mail,
  Phone,
  Pin,
  PinOff,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { ClipboardEntry } from '../../types/clipboardCapture';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { analyzeClipboardText, SmartPasteAnalysis } from '../../domain/clipboard/smartPasteService';
import styles from './ClipboardView.module.css';

interface ClipboardViewProps {
  compact?: boolean;
  onCloseWindow?: () => void;
  openEntryId?: string | null;
  onEntryOpened?: () => void;
}

type FilterKind = 'all' | 'text' | 'image' | 'pinned';
type SmartPreviewMode = 'raw' | 'clean' | 'list' | 'csv' | 'excel_csv' | 'markdown';

function formatRelativeTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ClipboardView: React.FC<ClipboardViewProps> = ({
  compact = false,
  onCloseWindow,
  openEntryId,
  onEntryOpened,
}) => {
  const { addTask, todayStr, setFeedback } = useTasks();
  const [entries, setEntries] = useState<ClipboardEntry[]>([]);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [search, setSearch] = useState('');
  const [imageCache, setImageCache] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedEntry, setExpandedEntry] = useState<ClipboardEntry | null>(null);
  const [smartMode, setSmartMode] = useState<SmartPreviewMode>('raw');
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
      setSmartMode('raw');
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

  const analysisById = useMemo(() => {
    const map = new Map<string, SmartPasteAnalysis>();
    for (const entry of filteredEntries) {
      if (entry.kind === 'text') {
        map.set(entry.id, analyzeClipboardText(entry.text || entry.preview || ''));
      }
    }
    return map;
  }, [filteredEntries]);

  const expandedAnalysis = useMemo(() => {
    if (!expandedEntry || expandedEntry.kind !== 'text') return null;
    return analyzeClipboardText(expandedEntry.text || expandedEntry.preview || '');
  }, [expandedEntry]);

  const markCopied = (key: string, label: string, closeCompact = true) => {
    setCopiedKey(key);
    setFeedback(label);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    if (closeCompact && compact && onCloseWindow) {
      window.setTimeout(() => onCloseWindow(), 260);
    }
  };

  const copyTransformedText = async (
    text: string,
    key: string,
    feedbackLabel: string,
    closeCompact = true
  ) => {
    try {
      if (isTauri()) {
        await invoke('copy_text_to_clipboard', { text });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      markCopied(key, feedbackLabel, closeCompact);
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const handleCopy = async (item: ClipboardEntry) => {
    if (!isTauri()) return;
    try {
      await invoke('copy_clipboard_entry', { id: item.id });
      markCopied(item.id, 'Panoya kopyalandı.');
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
    const analysis = analyzeClipboardText(item.text);
    const baseText = analysis.cleanedText || item.text.trim();
    const firstLine = baseText.split('\n')[0].slice(0, 120);
    await addTask({
      title: firstLine || 'Pano Görevi',
      notes: baseText.length > 120 ? baseText : null,
      scheduled_date: todayStr,
    });
    setFeedback('Bugünün görevlerine eklendi.');
  };

  const openSmartInspector = (item: ClipboardEntry, defaultMode: SmartPreviewMode = 'raw') => {
    setExpandedEntry(item);
    setSmartMode(defaultMode);
  };

  const activeExpandedText = useMemo(() => {
    if (!expandedEntry || !expandedAnalysis) return '';
    switch (smartMode) {
      case 'clean':
        return expandedAnalysis.cleanedText;
      case 'list':
        return expandedAnalysis.table?.asBulletList || expandedAnalysis.cleanedText;
      case 'csv':
        return expandedAnalysis.table?.asCsv || expandedAnalysis.cleanedText;
      case 'excel_csv':
        return expandedAnalysis.table?.asExcelCsv || expandedAnalysis.cleanedText;
      case 'markdown':
        return expandedAnalysis.table?.asMarkdown || expandedAnalysis.cleanedText;
      default:
        return expandedEntry.text || expandedEntry.preview;
    }
  }, [expandedEntry, expandedAnalysis, smartMode]);

  return (
    <div className={`${styles.container} ${compact ? styles.compactContainer : ''}`}>
      {compact ? (
        <div className={styles.compactHeader} data-tauri-drag-region>
          <div className={styles.compactTitleRow}>
            <Clipboard size={16} className={styles.compactIcon} />
            <span className={styles.compactTitle}>Akıllı Pano Geçmişi</span>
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
          title="Akıllı Pano Geçmişi"
          subtitle="Kopyaladığın metinler otomatik analiz edilir: temiz düz metin, tablo/Excel dönüşümü ve link/telefon/tutar ayıklama tek tıkla elinin altında. (Ctrl+Shift+V)"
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
          description="Bir metin, Excel tablosu veya ekran görüntüsü kopyaladığında burada akıllı dönüştürme seçenekleriyle görünür."
        />
      ) : (
        <div className={styles.grid}>
          {filteredEntries.map((item) => {
            const isCopied = copiedKey === item.id;
            const isLongText = item.kind === 'text' && (item.char_count > 180 || item.line_count > 3);
            const imgSrc = item.kind === 'image' ? imageCache[item.id] : undefined;
            const analysis = item.kind === 'text' ? analysisById.get(item.id) : undefined;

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
                    {analysis?.table && (
                      <span className={styles.smartBadgeTable}>
                        <Table2 size={10} /> Tablo · {analysis.table.rowCount}×{analysis.table.colCount}
                      </span>
                    )}
                    {item.kind === 'text' ? (
                      <span className={styles.metaText}>
                        {item.char_count} kr · {item.line_count} satır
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

                {/* Smart Paste 1-Click Transformations Bar */}
                {analysis?.hasSmartActions && (
                  <div className={styles.smartBar}>
                    <span className={styles.smartBarLabel}>
                      <Sparkles size={10} /> Akıllı
                    </span>

                    {analysis.needsCleaning && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:clean` ? styles.smartChipCopied : ''}`}
                        title={`Temiz düz metin kopyala (${analysis.cleaningReasons.join(', ')})`}
                        onClick={() =>
                          copyTransformedText(
                            analysis.cleanedText,
                            `${item.id}:clean`,
                            'Tertemiz düz metin panoya kopyalandı.'
                          )
                        }
                      >
                        {copiedKey === `${item.id}:clean` ? <Check size={11} /> : <Wand2 size={11} />}
                        Temiz Metin
                      </button>
                    )}

                    {analysis.table && (
                      <>
                        <button
                          type="button"
                          className={`${styles.smartChip} ${copiedKey === `${item.id}:list` ? styles.smartChipCopied : ''}`}
                          title="Tabloyu düzenli madde listesine çevirip kopyala"
                          onClick={() =>
                            copyTransformedText(
                              analysis.table!.asBulletList,
                              `${item.id}:list`,
                              'Tablo düzenli liste olarak kopyalandı.'
                            )
                          }
                        >
                          {copiedKey === `${item.id}:list` ? <Check size={11} /> : <List size={11} />}
                          Liste
                        </button>
                        <button
                          type="button"
                          className={`${styles.smartChip} ${copiedKey === `${item.id}:csv` ? styles.smartChipCopied : ''}`}
                          title="Tabloyu standart CSV (,) olarak kopyala"
                          onClick={() =>
                            copyTransformedText(
                              analysis.table!.asCsv,
                              `${item.id}:csv`,
                              'Tablo CSV olarak kopyalandı.'
                            )
                          }
                        >
                          {copiedKey === `${item.id}:csv` ? <Check size={11} /> : <FileSpreadsheet size={11} />}
                          CSV
                        </button>
                        <button
                          type="button"
                          className={`${styles.smartChip} ${copiedKey === `${item.id}:excel` ? styles.smartChipCopied : ''}`}
                          title="Türkçe Excel uyumlu noktalı virgüllü (;) CSV kopyala"
                          onClick={() =>
                            copyTransformedText(
                              analysis.table!.asExcelCsv,
                              `${item.id}:excel`,
                              'Tablo Excel-CSV (;) olarak kopyalandı.'
                            )
                          }
                        >
                          {copiedKey === `${item.id}:excel` ? <Check size={11} /> : <Table2 size={11} />}
                          Excel (;)
                        </button>
                      </>
                    )}

                    {analysis.urls.length > 0 && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:urls` ? styles.smartChipCopied : ''}`}
                        title={analysis.urls.join('\n')}
                        onClick={() =>
                          copyTransformedText(
                            analysis.urls.join('\n'),
                            `${item.id}:urls`,
                            `${analysis.urls.length} link ayıklanıp kopyalandı.`
                          )
                        }
                      >
                        {copiedKey === `${item.id}:urls` ? <Check size={11} /> : <Link2 size={11} />}
                        Link ({analysis.urls.length})
                      </button>
                    )}

                    {analysis.phones.length > 0 && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:phones` ? styles.smartChipCopied : ''}`}
                        title={analysis.phones.join('\n')}
                        onClick={() =>
                          copyTransformedText(
                            analysis.phones.join('\n'),
                            `${item.id}:phones`,
                            `${analysis.phones.length} telefon numarası kopyalandı.`
                          )
                        }
                      >
                        {copiedKey === `${item.id}:phones` ? <Check size={11} /> : <Phone size={11} />}
                        Tel ({analysis.phones.length})
                      </button>
                    )}

                    {analysis.amounts.length > 0 && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:amounts` ? styles.smartChipCopied : ''}`}
                        title={
                          analysis.amountTotals.length > 0
                            ? `Toplam: ${analysis.amountTotals.map((t) => t.formatted).join(' · ')}`
                            : undefined
                        }
                        onClick={() => {
                          const lines = analysis.amounts.map((a) => a.formatted);
                          if (analysis.amounts.length > 1 && analysis.amountTotals.length > 0) {
                            lines.push(
                              `Toplam: ${analysis.amountTotals.map((t) => t.formatted).join(' / ')}`
                            );
                          }
                          void copyTransformedText(
                            lines.join('\n'),
                            `${item.id}:amounts`,
                            `${analysis.amounts.length} tutar ayıklanıp kopyalandı.`
                          );
                        }}
                      >
                        {copiedKey === `${item.id}:amounts` ? <Check size={11} /> : <Coins size={11} />}
                        Tutar ({analysis.amounts.length})
                        {analysis.amountTotals.length === 1 ? ` · ${analysis.amountTotals[0].formatted}` : ''}
                      </button>
                    )}

                    {analysis.ibans.length > 0 && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:ibans` ? styles.smartChipCopied : ''}`}
                        title={analysis.ibans.join('\n')}
                        onClick={() =>
                          copyTransformedText(
                            analysis.ibans.join('\n'),
                            `${item.id}:ibans`,
                            `${analysis.ibans.length} IBAN kopyalandı.`
                          )
                        }
                      >
                        {copiedKey === `${item.id}:ibans` ? <Check size={11} /> : <Landmark size={11} />}
                        IBAN ({analysis.ibans.length})
                      </button>
                    )}

                    {analysis.emails.length > 0 && (
                      <button
                        type="button"
                        className={`${styles.smartChip} ${copiedKey === `${item.id}:emails` ? styles.smartChipCopied : ''}`}
                        title={analysis.emails.join('\n')}
                        onClick={() =>
                          copyTransformedText(
                            analysis.emails.join('\n'),
                            `${item.id}:emails`,
                            `${analysis.emails.length} e-posta adresi kopyalandı.`
                          )
                        }
                      >
                        {copiedKey === `${item.id}:emails` ? <Check size={11} /> : <Mail size={11} />}
                        E-posta ({analysis.emails.length})
                      </button>
                    )}
                  </div>
                )}

                <div className={styles.cardFooter}>
                  {(isLongText || analysis?.hasSmartActions) && item.kind === 'text' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={analysis?.hasSmartActions ? <Sparkles size={12} /> : <Expand size={12} />}
                      onClick={() =>
                        openSmartInspector(
                          item,
                          analysis?.table ? 'list' : analysis?.needsCleaning ? 'clean' : 'raw'
                        )
                      }
                    >
                      {analysis?.hasSmartActions ? 'Akıllı İncele' : 'Tamamını Gör'}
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

      {/* Smart Paste Inspector & Full Text Modal */}
      <Modal
        isOpen={Boolean(expandedEntry)}
        onClose={() => setExpandedEntry(null)}
        title={`Akıllı Pano Dönüştürücü (${expandedEntry?.char_count || 0} karakter)`}
        size="lg"
      >
        {expandedEntry && expandedAnalysis && (
          <div className={styles.expandedModalBody}>
            <div className={styles.smartModalTabs}>
              <button
                type="button"
                className={`${styles.smartTabBtn} ${smartMode === 'raw' ? styles.smartTabBtnActive : ''}`}
                onClick={() => setSmartMode('raw')}
              >
                <FileText size={13} /> Orijinal
              </button>
              <button
                type="button"
                className={`${styles.smartTabBtn} ${smartMode === 'clean' ? styles.smartTabBtnActive : ''}`}
                onClick={() => setSmartMode('clean')}
              >
                <Wand2 size={13} /> Temiz Düz Metin
              </button>
              {expandedAnalysis.table && (
                <>
                  <button
                    type="button"
                    className={`${styles.smartTabBtn} ${smartMode === 'list' ? styles.smartTabBtnActive : ''}`}
                    onClick={() => setSmartMode('list')}
                  >
                    <List size={13} /> Düzenli Liste
                  </button>
                  <button
                    type="button"
                    className={`${styles.smartTabBtn} ${smartMode === 'csv' ? styles.smartTabBtnActive : ''}`}
                    onClick={() => setSmartMode('csv')}
                  >
                    <FileSpreadsheet size={13} /> CSV (,)
                  </button>
                  <button
                    type="button"
                    className={`${styles.smartTabBtn} ${smartMode === 'excel_csv' ? styles.smartTabBtnActive : ''}`}
                    onClick={() => setSmartMode('excel_csv')}
                  >
                    <Table2 size={13} /> Excel CSV (;)
                  </button>
                  <button
                    type="button"
                    className={`${styles.smartTabBtn} ${smartMode === 'markdown' ? styles.smartTabBtnActive : ''}`}
                    onClick={() => setSmartMode('markdown')}
                  >
                    <Table2 size={13} /> Markdown Tablo
                  </button>
                </>
              )}
            </div>

            <pre className={styles.expandedPre}>{activeExpandedText}</pre>

            {(expandedAnalysis.urls.length > 0 ||
              expandedAnalysis.phones.length > 0 ||
              expandedAnalysis.amounts.length > 0 ||
              expandedAnalysis.emails.length > 0 ||
              expandedAnalysis.ibans.length > 0) && (
              <div className={styles.smartEntitiesPanel}>
                {expandedAnalysis.urls.length > 0 && (
                  <div className={styles.entityGroup}>
                    <div className={styles.entityGroupHeader}>
                      <span>🔗 Ayıklanan Linkler ({expandedAnalysis.urls.length})</span>
                      <button
                        type="button"
                        className={styles.smartChip}
                        onClick={() =>
                          copyTransformedText(
                            expandedAnalysis.urls.join('\n'),
                            'modal:urls',
                            'Tüm linkler kopyalandı.',
                            false
                          )
                        }
                      >
                        {copiedKey === 'modal:urls' ? <Check size={11} /> : <Copy size={11} />} Tümünü Kopyala
                      </button>
                    </div>
                    <div className={styles.entityList}>
                      {expandedAnalysis.urls.map((u) => (
                        <button
                          key={u}
                          type="button"
                          className={styles.entityChip}
                          onClick={() => copyTransformedText(u, `u:${u}`, 'Link kopyalandı.', false)}
                        >
                          {copiedKey === `u:${u}` ? <Check size={12} /> : <Copy size={11} />}
                          <span>{u}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {expandedAnalysis.phones.length > 0 && (
                  <div className={styles.entityGroup}>
                    <div className={styles.entityGroupHeader}>
                      <span>📞 Telefon Numaraları ({expandedAnalysis.phones.length})</span>
                      <button
                        type="button"
                        className={styles.smartChip}
                        onClick={() =>
                          copyTransformedText(
                            expandedAnalysis.phones.join('\n'),
                            'modal:phones',
                            'Tüm telefonlar kopyalandı.',
                            false
                          )
                        }
                      >
                        {copiedKey === 'modal:phones' ? <Check size={11} /> : <Copy size={11} />} Tümünü Kopyala
                      </button>
                    </div>
                    <div className={styles.entityList}>
                      {expandedAnalysis.phones.map((p) => (
                        <button
                          key={p}
                          type="button"
                          className={styles.entityChip}
                          onClick={() => copyTransformedText(p, `p:${p}`, 'Telefon kopyalandı.', false)}
                        >
                          {copiedKey === `p:${p}` ? <Check size={12} /> : <Copy size={11} />}
                          <span>{p}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {expandedAnalysis.amounts.length > 0 && (
                  <div className={styles.entityGroup}>
                    <div className={styles.entityGroupHeader}>
                      <span>💰 Tutarlar ({expandedAnalysis.amounts.length})</span>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {expandedAnalysis.amountTotals.map((t) => (
                          <button
                            key={t.currency}
                            type="button"
                            className={styles.totalPill}
                            title="Toplamı kopyala"
                            onClick={() =>
                              copyTransformedText(t.formatted, `tot:${t.currency}`, 'Toplam tutar kopyalandı.', false)
                            }
                          >
                            {copiedKey === `tot:${t.currency}` ? <Check size={11} /> : <Coins size={11} />}
                            Toplam: {t.formatted}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={styles.entityList}>
                      {expandedAnalysis.amounts.map((a, i) => (
                        <button
                          key={`${a.raw}-${i}`}
                          type="button"
                          className={styles.entityChip}
                          onClick={() =>
                            copyTransformedText(a.formatted, `a:${i}`, `${a.formatted} kopyalandı.`, false)
                          }
                        >
                          {copiedKey === `a:${i}` ? <Check size={12} /> : <Copy size={11} />}
                          <span>{a.formatted}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {expandedAnalysis.ibans.length > 0 && (
                  <div className={styles.entityGroup}>
                    <div className={styles.entityGroupHeader}>
                      <span>🏦 IBAN ({expandedAnalysis.ibans.length})</span>
                    </div>
                    <div className={styles.entityList}>
                      {expandedAnalysis.ibans.map((ib) => (
                        <button
                          key={ib}
                          type="button"
                          className={styles.entityChip}
                          onClick={() => copyTransformedText(ib, `ib:${ib}`, 'IBAN kopyalandı.', false)}
                        >
                          {copiedKey === `ib:${ib}` ? <Check size={12} /> : <Copy size={11} />}
                          <span>{ib}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {expandedAnalysis.emails.length > 0 && (
                  <div className={styles.entityGroup}>
                    <div className={styles.entityGroupHeader}>
                      <span>✉️ E-posta Adresleri ({expandedAnalysis.emails.length})</span>
                    </div>
                    <div className={styles.entityList}>
                      {expandedAnalysis.emails.map((em) => (
                        <button
                          key={em}
                          type="button"
                          className={styles.entityChip}
                          onClick={() => copyTransformedText(em, `em:${em}`, 'E-posta kopyalandı.', false)}
                        >
                          {copiedKey === `em:${em}` ? <Check size={12} /> : <Copy size={11} />}
                          <span>{em}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className={styles.expandedFooter}>
              <Button
                size="sm"
                variant="secondary"
                icon={<ListPlus size={13} />}
                onClick={() => {
                  void handleConvertToTask(expandedEntry);
                  setExpandedEntry(null);
                }}
              >
                Göreve Ekle
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={copiedKey === 'modal:active' ? <Check size={13} /> : <Copy size={13} />}
                onClick={() => {
                  void copyTransformedText(
                    activeExpandedText,
                    'modal:active',
                    'Dönüştürülmüş metin panoya kopyalandı.'
                  );
                  setExpandedEntry(null);
                }}
              >
                Seçili Görünümü Kopyala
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
