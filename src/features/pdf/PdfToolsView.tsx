import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Files,
  FolderOpen,
  ImagePlus,
  Loader2,
  Trash2,
} from 'lucide-react';
import { ScreenCaptureItem } from '../../types/clipboardCapture';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { Project } from '../../types/project';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { ModernSelect } from '../../components/ui/ModernSelect';
import { EmptyState } from '../../components/ui/EmptyState';
import styles from './PdfToolsView.module.css';

type PdfTab = 'images_to_pdf' | 'merge_pdfs';

interface ImagePageItem {
  id: string;
  name: string;
  path?: string;
  base64Data?: string;
  previewUrl?: string;
  sourceLabel: string;
}

interface PdfResult {
  file_path: string;
  page_count: number;
  size_bytes: number;
}

const projectRepo = new LocalProjectRepository();

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PdfToolsView: React.FC = () => {
  const { setFeedback } = useTasks();
  const [tab, setTab] = useState<PdfTab>('images_to_pdf');
  const [outputDir, setOutputDir] = useState('');

  // Images -> PDF states
  const [imagePages, setImagePages] = useState<ImagePageItem[]>([]);
  const [pageMode, setPageMode] = useState<'a4' | 'fit'>('a4');
  const [marginMm, setMarginMm] = useState<number>(8);
  const [imgPdfName, setImgPdfName] = useState('Dali-Belgeler');

  // Captures picker
  const [captures, setCaptures] = useState<ScreenCaptureItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [captureThumbs, setCaptureThumbs] = useState<Record<string, string>>({});
  const [capProjectFilter, setCapProjectFilter] = useState<string>('all');

  // Merge PDFs states
  const [pdfPaths, setPdfPaths] = useState<string[]>([]);
  const [mergePdfName, setMergePdfName] = useState('Dali-Birlesik-PDF');

  const [busy, setBusy] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<PdfResult | null>(null);

  const loadCaptures = useCallback(async () => {
    setProjects(projectRepo.getProjects());
    if (!isTauri()) return;
    try {
      const [dir, list] = await Promise.all([
        invoke<string>('get_pdf_default_dir'),
        invoke<ScreenCaptureItem[]>('get_screen_captures'),
      ]);
      setOutputDir((prev) => prev || dir);
      setCaptures(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCaptures();
  }, [loadCaptures]);

  // Tauri v2 native drag-drop listener (HTML5 onDrop does not fire when dragDropEnabled is true)
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
          setIsDraggingFiles(true);
        } else if (event.payload.type === 'leave') {
          setIsDraggingFiles(false);
        } else if (event.payload.type === 'drop') {
          setIsDraggingFiles(false);
          const paths = event.payload.paths || [];
          const imageExts = /\.(png|jpe?g|webp|bmp)$/i;
          const pdfExts = /\.pdf$/i;

          const droppedImages = paths.filter((p) => imageExts.test(p));
          const droppedPdfs = paths.filter((p) => pdfExts.test(p));

          if (droppedImages.length > 0) {
            const items: ImagePageItem[] = droppedImages.map((p, idx) => ({
              id: `drop-path-${Date.now()}-${idx}`,
              name: p.split(/[\\/]/).pop() || p,
              path: p,
              sourceLabel: 'Sürükle-Bırak',
            }));
            setImagePages((prev) => [...prev, ...items]);
            setTab('images_to_pdf');
          }
          if (droppedPdfs.length > 0) {
            setPdfPaths((prev) => [...prev, ...droppedPdfs]);
            if (droppedImages.length === 0) {
              setTab('merge_pdfs');
            }
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const filteredCaptures = useMemo(() => {
    return captures.filter((c) => {
      if (capProjectFilter === 'all') return true;
      if (capProjectFilter === 'general') return !c.project_id;
      return c.project_id === capProjectFilter;
    });
  }, [captures, capProjectFilter]);

  useEffect(() => {
    if (!isTauri()) return;
    for (const c of filteredCaptures.slice(0, 12)) {
      if (!captureThumbs[c.id]) {
        invoke<string>('get_capture_image_data', { path: c.image_path })
          .then((url) => setCaptureThumbs((prev) => ({ ...prev, [c.id]: url })))
          .catch(() => {});
      }
    }
  }, [filteredCaptures, captureThumbs]);

  const handlePickImageFiles = async () => {
    if (!isTauri()) return;
    try {
      const files = await invoke<string[]>('pick_files_dialog', {
        title: 'PDF için Görseller Seç',
        filter: 'Görseller (*.png;*.jpg;*.jpeg;*.webp;*.bmp)|*.png;*.jpg;*.jpeg;*.webp;*.bmp',
        multiselect: true,
      });
      if (!files.length) return;
      const items: ImagePageItem[] = files.map((f, idx) => ({
        id: `file-${Date.now()}-${idx}`,
        name: f.split(/[\\/]/).pop() || f,
        path: f,
        sourceLabel: 'Dosya',
      }));
      setImagePages((prev) => [...prev, ...items]);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleAddCapturePage = (cap: ScreenCaptureItem) => {
    setImagePages((prev) => [
      ...prev,
      {
        id: `cap-${cap.id}-${Date.now()}`,
        name: cap.title,
        path: cap.image_path,
        previewUrl: captureThumbs[cap.id],
        sourceLabel: cap.section || 'Ekran Yakalaması',
      },
    ]);
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const loaded: ImagePageItem[] = await Promise.all(
      files.map(
        (file, idx) =>
          new Promise<ImagePageItem>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = String(reader.result || '');
              resolve({
                id: `drop-${Date.now()}-${idx}`,
                name: file.name,
                base64Data: dataUrl,
                previewUrl: dataUrl,
                sourceLabel: 'Sürükle-Bırak',
              });
            };
            reader.readAsDataURL(file);
          })
      )
    );
    setImagePages((prev) => [...prev, ...loaded]);
  };

  const moveImagePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= imagePages.length) return;
    setImagePages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handlePickPdfFiles = async () => {
    if (!isTauri()) return;
    try {
      const files = await invoke<string[]>('pick_files_dialog', {
        title: 'Birleştirilecek PDF Dosyalarını Seç',
        filter: 'PDF Dosyaları (*.pdf)|*.pdf',
        multiselect: true,
      });
      if (!files.length) return;
      setPdfPaths((prev) => [...prev, ...files]);
    } catch (err) {
      setError(String(err));
    }
  };

  const movePdfPath = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pdfPaths.length) return;
    setPdfPaths((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handlePickOutputDir = async () => {
    if (!isTauri()) return;
    try {
      const chosen = await invoke<string | null>('pick_folder_dialog', {
        title: 'PDF Kayıt Klasörünü Seç',
      });
      if (chosen) setOutputDir(chosen);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleCreatePdfFromImages = async () => {
    if (!isTauri() || imagePages.length === 0) return;
    setBusy(true);
    setError(null);
    setLastResult(null);
    try {
      const res = await invoke<PdfResult>('images_to_pdf', {
        request: {
          sources: imagePages.map((p) => ({
            path: p.path || null,
            base64_data: p.base64Data || null,
          })),
          file_name: imgPdfName.trim() || 'Dali-Belgeler',
          output_dir: outputDir.trim() || null,
          page_mode: pageMode,
          margin_mm: marginMm,
        },
      });
      setLastResult(res);
      setFeedback(`PDF oluşturuldu (${res.page_count} sayfa).`);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMergePdfs = async () => {
    if (!isTauri() || pdfPaths.length < 2) return;
    setBusy(true);
    setError(null);
    setLastResult(null);
    try {
      const res = await invoke<PdfResult>('merge_pdfs', {
        request: {
          input_paths: pdfPaths,
          file_name: mergePdfName.trim() || 'Dali-Birlesik-PDF',
          output_dir: outputDir.trim() || null,
        },
      });
      setLastResult(res);
      setFeedback(`PDF birleştirildi (${res.page_count} sayfa).`);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPath = async (filePath: string, reveal: boolean) => {
    if (!isTauri()) return;
    try {
      await invoke('open_media_path', { path: filePath, reveal });
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className={styles.container}>
      <PageHeader
        title="PDF Stüdyo"
        subtitle="Ekran görüntülerinden veya bilgisayardaki görsellerden tek tıkla PDF oluştur, ya da birden fazla PDF'i birleştir."
        icon={<FilePlus2 size={18} />}
        actions={
          <SegmentedControl
            value={tab}
            onChange={(val) => {
              setTab(val);
              setError(null);
            }}
            options={[
              { value: 'images_to_pdf', label: 'Görsel → PDF', icon: <ImagePlus size={13} /> },
              { value: 'merge_pdfs', label: 'PDF Birleştir', icon: <Files size={13} /> },
            ]}
          />
        }
      />

      {error && <div className={styles.errorBox}>{error}</div>}

      {lastResult && (
        <div className={styles.resultBanner}>
          <div className={styles.resultLeft}>
            <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
            <div>
              <div className={styles.resultTitle}>PDF Hazır ({lastResult.page_count} sayfa · {formatBytes(lastResult.size_bytes)})</div>
              <div className={styles.resultPath}>{lastResult.file_path}</div>
            </div>
          </div>
          <div className={styles.resultActions}>
            <Button
              size="sm"
              variant="secondary"
              icon={<FolderOpen size={13} />}
              onClick={() => handleOpenPath(lastResult.file_path, true)}
            >
              Klasörde Göster
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<ExternalLink size={13} />}
              onClick={() => handleOpenPath(lastResult.file_path, false)}
            >
              PDF'i Aç
            </Button>
          </div>
        </div>
      )}

      {tab === 'images_to_pdf' ? (
        <div className={styles.studioGrid}>
          <Card padding="md" className={styles.leftCol}>
            <div className={styles.blockHeader}>
              <span className={styles.blockTitle}>1. Kaynak Görselleri Ekle</span>
              <Button size="sm" variant="secondary" icon={<ImagePlus size={13} />} onClick={handlePickImageFiles}>
                Bilgisayardan Seç
              </Button>
            </div>

            <div
              className={styles.dropZone}
              style={
                isDraggingFiles
                  ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' }
                  : undefined
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropFiles}
            >
              <ImagePlus size={20} style={{ color: 'var(--accent)' }} />
              <span>Görselleri buraya sürükleyip bırakabilirsin (PNG, JPG, WEBP)</span>
            </div>

            <div className={styles.capturesPickerHeader}>
              <span className={styles.subLabel}>
                <Camera size={13} /> Dali Ekran Yakalamalarından Ekle ({filteredCaptures.length})
              </span>
              <ModernSelect
                size="sm"
                ariaLabel="Proje filtresi"
                value={capProjectFilter}
                onChange={setCapProjectFilter}
                options={[
                  { value: 'all', label: 'Tüm Projeler' },
                  { value: 'general', label: 'Genel Arşiv' },
                  ...projects.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
            </div>

            {filteredCaptures.length === 0 ? (
              <div className={styles.emptyCaptures}>
                Kayıtlı ekran görüntüsü yok. Ctrl+P ile alıp tek tıkla buraya ekleyebilirsin.
              </div>
            ) : (
              <div className={styles.capturePickerGrid}>
                {filteredCaptures.map((cap) => (
                  <button
                    key={cap.id}
                    type="button"
                    className={styles.capturePickCard}
                    onClick={() => handleAddCapturePage(cap)}
                    title="PDF sayfası olarak ekle"
                  >
                    {captureThumbs[cap.id] ? (
                      <img src={captureThumbs[cap.id]} alt={cap.title} className={styles.capturePickImg} />
                    ) : (
                      <div className={styles.capturePickFallback} />
                    )}
                    <div className={styles.capturePickMeta}>
                      <span className={styles.capturePickTitle}>{cap.title}</span>
                      <span className={styles.capturePickSec}>+ {cap.section || 'Genel'}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card padding="md" className={styles.rightCol}>
            <div className={styles.blockHeader}>
              <span className={styles.blockTitle}>2. Sayfa Sırası & Ayarlar ({imagePages.length} sayfa)</span>
              {imagePages.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setImagePages([])}>
                  Temizle
                </Button>
              )}
            </div>

            {imagePages.length === 0 ? (
              <EmptyState
                icon={<FilePlus2 size={18} />}
                title="Henüz sayfa eklenmedi"
                description="Soldan ekran yakalamalarına tıkla veya bilgisayardan görsel seç."
              />
            ) : (
              <div className={styles.pageList}>
                {imagePages.map((pg, idx) => (
                  <div key={pg.id} className={styles.pageRow}>
                    <span className={styles.pageNum}>{idx + 1}</span>
                    <div className={styles.pageInfo}>
                      <span className={styles.pageName}>{pg.name}</span>
                      <span className={styles.pageSrc}>{pg.sourceLabel}</span>
                    </div>
                    <div className={styles.pageActions}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => moveImagePage(idx, -1)}
                        disabled={idx === 0}
                        title="Yukarı taşı"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => moveImagePage(idx, 1)}
                        disabled={idx === imagePages.length - 1}
                        title="Aşağı taşı"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => setImagePages((prev) => prev.filter((x) => x.id !== pg.id))}
                        title="Kaldır"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.optionsGrid}>
              <label className={styles.field}>
                <span>Sayfa Boyutu</span>
                <ModernSelect
                  fullWidth
                  ariaLabel="Sayfa Boyutu"
                  value={pageMode}
                  onChange={(val) => setPageMode(val as 'a4' | 'fit')}
                  options={[
                    { value: 'a4', label: 'A4 (Otomatik Dikey/Yatay)' },
                    { value: 'fit', label: 'Görsel Boyutuna Tam Sığdır' },
                  ]}
                />
              </label>

              <label className={styles.field}>
                <span>Kenar Boşluğu</span>
                <ModernSelect
                  fullWidth
                  ariaLabel="Kenar Boşluğu"
                  value={String(marginMm)}
                  onChange={(val) => setMarginMm(Number(val))}
                  options={[
                    { value: '0', label: 'Kenar Boşluğu Yok (0 mm)' },
                    { value: '8', label: 'İnce Boşluk (8 mm)' },
                    { value: '16', label: 'Geniş Boşluk (16 mm)' },
                  ]}
                />
              </label>
            </div>

            <div className={styles.optionsGrid}>
              <label className={styles.field}>
                <span>PDF Dosya Adı</span>
                <input
                  type="text"
                  className={styles.input}
                  value={imgPdfName}
                  onChange={(e) => setImgPdfName(e.target.value)}
                />
              </label>

              <label className={styles.field}>
                <span>Kayıt Klasörü</span>
                <div className={styles.dirRow}>
                  <input
                    type="text"
                    className={styles.input}
                    value={outputDir}
                    onChange={(e) => setOutputDir(e.target.value)}
                  />
                  <Button size="sm" variant="secondary" icon={<FolderOpen size={13} />} onClick={handlePickOutputDir}>
                    Seç
                  </Button>
                </div>
              </label>
            </div>

            <Button
              variant="primary"
              size="md"
              disabled={busy || imagePages.length === 0}
              onClick={handleCreatePdfFromImages}
              icon={
                busy ? (
                  <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <FilePlus2 size={15} />
                )
              }
            >
              {busy ? 'PDF Oluşturuluyor...' : `Tek Tıkla PDF Oluştur (${imagePages.length} Sayfa)`}
            </Button>
          </Card>
        </div>
      ) : (
        <Card padding="md" className={styles.mergeCard}>
          <div className={styles.blockHeader}>
            <span className={styles.blockTitle}>Birleştirilecek PDF Dosyaları ({pdfPaths.length})</span>
            <Button size="sm" variant="primary" icon={<Files size={13} />} onClick={handlePickPdfFiles}>
              PDF Dosyaları Ekle
            </Button>
          </div>

          {pdfPaths.length === 0 ? (
            <EmptyState
              icon={<Files size={20} />}
              title="Henüz PDF seçilmedi"
              description="Birleştirmek istediğin 2 veya daha fazla PDF dosyasını seçip sırasını ayarlayabilirsin."
              action={
                <Button size="sm" variant="primary" icon={<Files size={13} />} onClick={handlePickPdfFiles}>
                  PDF Seç
                </Button>
              }
            />
          ) : (
            <div className={styles.pageList}>
              {pdfPaths.map((p, idx) => (
                <div key={`${p}-${idx}`} className={styles.pageRow}>
                  <span className={styles.pageNum}>{idx + 1}</span>
                  <div className={styles.pageInfo}>
                    <span className={styles.pageName}>{p.split(/[\\/]/).pop()}</span>
                    <span className={styles.pageSrc}>{p}</span>
                  </div>
                  <div className={styles.pageActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => movePdfPath(idx, -1)}
                      disabled={idx === 0}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => movePdfPath(idx, 1)}
                      disabled={idx === pdfPaths.length - 1}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => setPdfPaths((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={styles.optionsGrid}>
            <label className={styles.field}>
              <span>Çıktı Dosya Adı</span>
              <input
                type="text"
                className={styles.input}
                value={mergePdfName}
                onChange={(e) => setMergePdfName(e.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span>Kayıt Klasörü</span>
              <div className={styles.dirRow}>
                <input
                  type="text"
                  className={styles.input}
                  value={outputDir}
                  onChange={(e) => setOutputDir(e.target.value)}
                />
                <Button size="sm" variant="secondary" icon={<FolderOpen size={13} />} onClick={handlePickOutputDir}>
                  Seç
                </Button>
              </div>
            </label>
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={busy || pdfPaths.length < 2}
            onClick={handleMergePdfs}
            icon={
              busy ? (
                <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Files size={15} />
              )
            }
          >
            {busy ? 'Birleştiriliyor...' : `PDF'leri Birleştir (${pdfPaths.length} Dosya)`}
          </Button>
        </Card>
      )}
    </div>
  );
};
