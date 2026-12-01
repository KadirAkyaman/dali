import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  ImageDown,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  computeReductionPercent,
  formatBytes,
  slugifyTurkishFilename,
} from './imageSlug';
import styles from './ImageToolsView.module.css';

type OutputFormat = 'webp' | 'jpeg' | 'png' | 'original';

interface ImageItem {
  id: string;
  originalName: string;
  originalExt: string;
  dataUrl: string;
  originalBytes: number;
  width: number;
  height: number;
}

interface ImageEstimate {
  convertedBytes: number;
  targetWidth: number;
  targetHeight: number;
}

interface ConvertedSaveResult {
  file_path: string;
  size_bytes: number;
}

interface BatchResult {
  savedPaths: string[];
  totalOriginalBytes: number;
  totalConvertedBytes: number;
}

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|bmp|gif|avif)$/i;

function getMimeAndExt(
  format: OutputFormat,
  originalExt: string
): { mime: string; ext: string } {
  if (format === 'webp') return { mime: 'image/webp', ext: 'webp' };
  if (format === 'jpeg') return { mime: 'image/jpeg', ext: 'jpg' };
  if (format === 'png') return { mime: 'image/png', ext: 'png' };
  const lower = originalExt.toLowerCase();
  if (lower === 'jpg' || lower === 'jpeg') return { mime: 'image/jpeg', ext: 'jpg' };
  if (lower === 'webp') return { mime: 'image/webp', ext: 'webp' };
  return { mime: 'image/png', ext: 'png' };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    img.src = src;
  });
}

async function renderImageToBlob(
  item: ImageItem,
  format: OutputFormat,
  quality: number,
  scalePercent: number
): Promise<{ blob: Blob; targetWidth: number; targetHeight: number }> {
  const img = await loadHtmlImage(item.dataUrl);
  const ratio = Math.max(0.1, Math.min(1, scalePercent / 100));
  const targetWidth = Math.max(1, Math.round((item.width || img.naturalWidth) * ratio));
  const targetHeight = Math.max(1, Math.round((item.height || img.naturalHeight) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas bağlamı oluşturulamadı.');

  const { mime } = getMimeAndExt(format, item.originalExt);
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Görsel dönüştürülemedi.'));
      },
      mime,
      mime === 'image/png' ? undefined : Math.max(0.1, Math.min(1, quality / 100))
    );
  });

  return { blob, targetWidth, targetHeight };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Veri okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

export const ImageToolsView: React.FC = () => {
  const { setFeedback } = useTasks();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [estimates, setEstimates] = useState<Record<string, ImageEstimate>>({});
  const [format, setFormat] = useState<OutputFormat>('webp');
  const [quality, setQuality] = useState<number>(82);
  const [scalePercent, setScalePercent] = useState<number>(100);
  const [stripMetadata, setStripMetadata] = useState<boolean>(true);
  const [customFileName, setCustomFileName] = useState<string>('');
  const [outputDir, setOutputDir] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<BatchResult | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    invoke<string>('get_pdf_default_dir')
      .then((dir) => setOutputDir((prev) => prev || dir))
      .catch(() => {});
  }, []);

  const addImageFromDataUrl = useCallback(
    async (name: string, dataUrl: string, bytes: number) => {
      const img = await loadHtmlImage(dataUrl);
      const extMatch = name.match(/\.([^.]+)$/);
      const item: ImageItem = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        originalName: name,
        originalExt: extMatch ? extMatch[1].toLowerCase() : 'png',
        dataUrl,
        originalBytes: bytes,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
      setImages((prev) => [...prev, item]);
      setLastResult(null);
      setError(null);
    },
    []
  );

  const addImageFromPath = useCallback(
    async (path: string) => {
      try {
        const info = await invoke<{ size_bytes: number; data_url: string }>(
          'get_image_file_info',
          { path }
        );
        const name = path.split(/[\\/]/).pop() || 'gorsel.png';
        await addImageFromDataUrl(name, info.data_url, info.size_bytes);
      } catch (err) {
        setError(String(err));
      }
    },
    [addImageFromDataUrl]
  );

  const addImageFiles = useCallback(
    async (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/') && !IMAGE_EXT_REGEX.test(file.name)) continue;
        const dataUrl = await blobToDataUrl(file);
        await addImageFromDataUrl(file.name, dataUrl, file.size);
      }
    },
    [addImageFromDataUrl]
  );

  // Tauri native drag-drop support
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
          setIsDragging(true);
        } else if (event.payload.type === 'leave') {
          setIsDragging(false);
        } else if (event.payload.type === 'drop') {
          setIsDragging(false);
          const paths = (event.payload.paths || []).filter((p) => IMAGE_EXT_REGEX.test(p));
          for (const p of paths) {
            void addImageFromPath(p);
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
  }, [addImageFromPath]);

  // Live size estimation whenever images or settings change
  useEffect(() => {
    let cancelled = false;
    if (images.length === 0) {
      setEstimates({});
      return;
    }

    const timer = window.setTimeout(async () => {
      const next: Record<string, ImageEstimate> = {};
      for (const item of images) {
        if (cancelled) return;
        try {
          const { blob, targetWidth, targetHeight } = await renderImageToBlob(
            item,
            format,
            quality,
            scalePercent
          );
          next[item.id] = {
            convertedBytes: blob.size,
            targetWidth,
            targetHeight,
          };
        } catch {
          // ignore
        }
      }
      if (!cancelled) setEstimates(next);
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [images, format, quality, scalePercent]);

  const handlePickFiles = async () => {
    if (!isTauri()) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const files = await invoke<string[]>('pick_files_dialog', {
        title: 'Dönüştürülecek Görselleri Seç',
        filter:
          'Görseller (*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif)|*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif',
        multiselect: true,
      });
      for (const f of files) {
        await addImageFromPath(f);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  const handlePickFolder = async () => {
    if (!isTauri()) return;
    try {
      const chosen = await invoke<string | null>('pick_folder_dialog', {
        title: 'Kayıt Klasörünü Seç',
      });
      if (chosen) setOutputDir(chosen);
    } catch (err) {
      setError(String(err));
    }
  };

  const getTargetFilename = useCallback(
    (item: ImageItem, idx: number, total: number): string => {
      const { ext } = getMimeAndExt(format, item.originalExt);
      const rawBase = customFileName.trim()
        ? customFileName.trim()
        : item.originalName.replace(/\.[^.]+$/, '');
      const slug = slugifyTurkishFilename(rawBase);
      if (customFileName.trim() && total > 1) {
        return `${slug}-${idx + 1}.${ext}`;
      }
      return `${slug}.${ext}`;
    },
    [customFileName, format]
  );

  const previewSlug = useMemo(() => {
    const sampleExt =
      images[0] ? getMimeAndExt(format, images[0].originalExt).ext : format === 'original' ? 'webp' : format;
    const raw = customFileName.trim() || (images[0]?.originalName.replace(/\.[^.]+$/, '') ?? 'ornek gorsel adi');
    return `${slugifyTurkishFilename(raw)}.${sampleExt}`;
  }, [customFileName, format, images]);

  const handleConvertAndSave = async () => {
    if (images.length === 0) return;
    setBusy(true);
    setError(null);
    setLastResult(null);

    try {
      const savedPaths: string[] = [];
      let totalOriginalBytes = 0;
      let totalConvertedBytes = 0;

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        totalOriginalBytes += item.originalBytes;
        const targetName = getTargetFilename(item, i, images.length);

        const canKeepRaw =
          !stripMetadata &&
          format === 'original' &&
          scalePercent === 100 &&
          quality === 100;

        let dataUrlToSave: string;
        let outBytes: number;

        if (canKeepRaw) {
          dataUrlToSave = item.dataUrl;
          outBytes = item.originalBytes;
        } else {
          const { blob } = await renderImageToBlob(item, format, quality, scalePercent);
          dataUrlToSave = await blobToDataUrl(blob);
          outBytes = blob.size;
        }

        if (isTauri()) {
          const res = await invoke<ConvertedSaveResult>('save_converted_image', {
            outputDir,
            fileName: targetName,
            base64Data: dataUrlToSave,
          });
          savedPaths.push(res.file_path);
          totalConvertedBytes += res.size_bytes;
        } else {
          const a = document.createElement('a');
          a.href = dataUrlToSave;
          a.download = targetName;
          a.click();
          savedPaths.push(targetName);
          totalConvertedBytes += outBytes;
        }
      }

      setLastResult({
        savedPaths,
        totalOriginalBytes,
        totalConvertedBytes,
      });
      setFeedback(
        `${savedPaths.length} görsel dönüştürülüp kaydedildi (${formatBytes(totalOriginalBytes)} → ${formatBytes(totalConvertedBytes)}).`
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page}>
      <PageHeader
        eyebrow="ARAÇLAR"
        title="Görsel Dönüştürücü"
        subtitle="Görselleri WebP/JPEG/PNG formatına dönüştür, boyutunu küçült, meta verileri temizle ve SEO uyumlu adla kaydet."
        icon={<ImageDown size={20} />}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void addImageFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className={styles.workspaceGrid}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            className={`${styles.dropzone} ${isDragging ? styles.dropzoneActive : ''}`}
            onClick={() => void handlePickFiles()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void addImageFiles(e.dataTransfer.files);
              }
            }}
          >
            <div className={styles.dropIconWrap}>
              <ImagePlus size={22} />
            </div>
            <p className={styles.dropTitle}>
              Görselleri buraya sürükleyip bırak veya seç
            </p>
            <p className={styles.dropSub}>
              PNG, JPG, WebP, BMP, GIF desteklenir · Çoklu dosya dönüştürme
            </p>
            <div className={styles.dropActions} onClick={(e) => e.stopPropagation()}>
              <Button
                variant="primary"
                size="sm"
                icon={<ImagePlus size={14} />}
                onClick={() => void handlePickFiles()}
              >
                Görsel Seç
              </Button>
              {images.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 size={14} />}
                  onClick={() => {
                    setImages([]);
                    setEstimates({});
                    setLastResult(null);
                  }}
                >
                  Temizle
                </Button>
              )}
            </div>
          </div>

          <Card>
            <div className={styles.queueHeader}>
              <span className={styles.queueTitle}>
                <Sparkles size={15} color="var(--accent)" />
                <span>Seçilen Görseller ({images.length})</span>
              </span>
            </div>

            {images.length === 0 ? (
              <EmptyState
                icon={<ImageDown size={24} />}
                title="Henüz görsel eklenmedi"
                description="Yukarıdaki alana sürükle-bırak yapabilir veya Görsel Seç butonunu kullanabilirsin."
              />
            ) : (
              <div className={styles.queueList}>
                {images.map((item, idx) => {
                  const est = estimates[item.id];
                  const reduction = est
                    ? computeReductionPercent(item.originalBytes, est.convertedBytes)
                    : 0;
                  const targetName = getTargetFilename(item, idx, images.length);
                  return (
                    <div key={item.id} className={styles.imageCard}>
                      <img
                        src={item.dataUrl}
                        alt={item.originalName}
                        className={styles.thumb}
                      />
                      <div className={styles.imageInfo}>
                        <div className={styles.imageOrigName} title={item.originalName}>
                          {item.originalName}
                        </div>
                        <div className={styles.imageMetaRow}>
                          <span>
                            {item.width}×{item.height}
                            {est && (est.targetWidth !== item.width || est.targetHeight !== item.height)
                              ? ` → ${est.targetWidth}×${est.targetHeight}`
                              : ''}
                          </span>
                          <span>·</span>
                          <span>{formatBytes(item.originalBytes)}</span>
                          {est && (
                            <>
                              <span>→</span>
                              <strong>{formatBytes(est.convertedBytes)}</strong>
                              <span
                                className={`${styles.sizeBadge} ${
                                  reduction < 0 ? styles.sizeBadgeWarn : ''
                                }`}
                              >
                                {reduction >= 0 ? `-%${reduction}` : `+%${Math.abs(reduction)}`}
                              </span>
                            </>
                          )}
                        </div>
                        <div className={styles.slugTarget} title={targetName}>
                          → {targetName}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        onClick={() =>
                          setImages((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        title="Görseli kaldır"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <Card className={styles.controlsCard}>
          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Çıktı Formatı</span>
            </div>
            <div className={styles.formatGrid}>
              {(
                [
                  { id: 'webp', label: 'WebP' },
                  { id: 'jpeg', label: 'JPEG' },
                  { id: 'png', label: 'PNG' },
                  { id: 'original', label: 'Orijinal' },
                ] as { id: OutputFormat; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.formatBtn} ${
                    format === opt.id ? styles.formatBtnActive : ''
                  }`}
                  onClick={() => setFormat(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Boyut Küçültme / Çözünürlük Ölçeği</span>
              <span className={styles.controlValue}>%{scalePercent}</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={scalePercent}
              onChange={(e) => setScalePercent(Number(e.target.value))}
              className={styles.slider}
            />
            <div className={styles.presetRow}>
              {[100, 75, 50, 25].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`${styles.presetBtn} ${
                    scalePercent === pct ? styles.presetBtnActive : ''
                  }`}
                  onClick={() => setScalePercent(pct)}
                >
                  {pct === 100 ? '%100 (Orijinal)' : `%${pct}`}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Sıkıştırma Kalitesi (Size Reduce)</span>
              <span className={styles.controlValue}>%{quality}</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className={styles.slider}
              disabled={format === 'png'}
            />
            <div className={styles.presetRow}>
              {[
                { q: 92, label: 'Yüksek (%92)' },
                { q: 80, label: 'Dengeli (%80)' },
                { q: 55, label: 'Maksimum Küçültme (%55)' },
              ].map((p) => (
                <button
                  key={p.q}
                  type="button"
                  disabled={format === 'png'}
                  className={`${styles.presetBtn} ${
                    quality === p.q ? styles.presetBtnActive : ''
                  }`}
                  onClick={() => setQuality(p.q)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {format === 'png' && (
              <span className={styles.hintText}>
                PNG kayıpsız formattır. En yüksek boyut düşüşü için WebP önerilir.
              </span>
            )}
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />
            <span className={styles.checkboxText}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={13} color="var(--accent)" />
                Meta verileri sil (EXIF, konum, kamera bilgisi)
              </strong>
              <small>
                Dönüştürme sırasında tüm gizli meta veriler temizlenir.
              </small>
            </span>
          </label>

          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Dosya Adı (Türkçe → İngilizce Slug)</span>
            </div>
            <input
              type="text"
              className={styles.textInput}
              placeholder="Örn: İstanbul Boğazı Gün Batımı"
              value={customFileName}
              onChange={(e) => setCustomFileName(e.target.value)}
            />
            <div className={styles.slugPreviewBox}>
              <span>Çıktı adı: {previewSlug}</span>
            </div>
          </div>

          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Kayıt Klasörü</span>
            </div>
            <div className={styles.dirRow}>
              <input
                type="text"
                className={styles.textInput}
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                placeholder="Kayıt klasörü seçin..."
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<FolderOpen size={14} />}
                onClick={() => void handlePickFolder()}
              >
                Seç
              </Button>
            </div>
          </div>

          {error && <div className={styles.errorBox}>{error}</div>}

          <Button
            variant="primary"
            size="md"
            disabled={images.length === 0 || busy}
            onClick={() => void handleConvertAndSave()}
            icon={busy ? <Loader2 size={15} /> : <ImageDown size={15} />}
          >
            {busy
              ? 'Dönüştürülüyor...'
              : `Dönüştür ve Kaydet (${images.length})`}
          </Button>

          {lastResult && (
            <div className={styles.resultBox}>
              <div className={styles.resultHeader}>
                <span className={styles.resultTitle}>
                  <CheckCircle2 size={15} />
                  <span>{lastResult.savedPaths.length} görsel kaydedildi</span>
                </span>
                {isTauri() && outputDir && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ExternalLink size={12} />}
                    onClick={() => {
                      void invoke('open_pdf_file', { path: outputDir }).catch(() => {});
                    }}
                  >
                    Klasörü Aç
                  </Button>
                )}
              </div>
              <span className={styles.resultMeta}>
                Toplam boyut: {formatBytes(lastResult.totalOriginalBytes)} →{' '}
                <strong>{formatBytes(lastResult.totalConvertedBytes)}</strong> (
                %{computeReductionPercent(lastResult.totalOriginalBytes, lastResult.totalConvertedBytes)}{' '}
                tasarruf)
              </span>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
};
