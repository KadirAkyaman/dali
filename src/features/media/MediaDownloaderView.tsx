import React, { useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Link2,
  Loader2,
  Music,
  ShieldCheck,
  Sparkles,
  Trash2,
  VideoOff,
  Wrench,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useTasks } from '../../app/providers/TaskProvider';
import styles from './MediaDownloaderView.module.css';

interface MediaToolsStatus {
  yt_dlp_ready: boolean;
  ffmpeg_ready: boolean;
  default_download_dir: string;
}

interface MediaInspectResult {
  title: string;
  uploader: string;
  duration_seconds: number | null;
  thumbnail: string | null;
  platform: string;
  webpage_url: string;
  available_heights: number[];
}

interface MediaDownloadProgress {
  id: string;
  percent: number;
  speed: string;
  eta: string;
  status: 'downloading' | 'processing' | 'done' | 'error';
  file_path: string | null;
  error: string | null;
}

interface DownloadHistoryItem {
  id: string;
  title: string;
  platform: string;
  mode: DownloadMode;
  quality: string;
  strippedMetadata: boolean;
  filePath: string;
  completedAt: string;
}

type DownloadMode = 'video_audio' | 'audio_only' | 'video_only';

const HISTORY_STORAGE_KEY = 'dali_media_download_history';

function detectPlatformBadge(url: string): string | null {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('facebook.com') || lower.includes('fb.watch')) return 'Facebook';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'X';
  if (lower.startsWith('http://') || lower.startsWith('https://')) return 'Web';
  return null;
}

function formatDuration(sec: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '';
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const MediaDownloaderView: React.FC = () => {
  const { setFeedback } = useTasks();

  const [tools, setTools] = useState<MediaToolsStatus | null>(null);
  const [installingTools, setInstallingTools] = useState(false);
  const [toolInstallMsg, setToolInstallMsg] = useState('');

  const [url, setUrl] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInspectResult | null>(null);

  const [mode, setMode] = useState<DownloadMode>('video_audio');
  const [videoQuality, setVideoQuality] = useState<string>('best');
  const [audioQuality, setAudioQuality] = useState<string>('320k');
  const [stripMetadata, setStripMetadata] = useState<boolean>(true);
  const [outputDir, setOutputDir] = useState<string>('');

  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<MediaDownloadProgress | null>(null);

  const [history, setHistory] = useState<DownloadHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    if (!isTauri()) return;
    invoke<MediaToolsStatus>('check_media_tools')
      .then((res) => {
        setTools(res);
        setOutputDir((prev) => prev || res.default_download_dir);
      })
      .catch(() => {});

    let unlistenProg: (() => void) | undefined;
    let unlistenTool: (() => void) | undefined;

    listen<MediaDownloadProgress>('dali://media-download-progress', (ev) => {
      setProgress(ev.payload);
    }).then((fn) => {
      unlistenProg = fn;
    });

    listen<{ stage: string; message: string }>('dali://media-tool-progress', (ev) => {
      setToolInstallMsg(ev.payload.message);
    }).then((fn) => {
      unlistenTool = fn;
    });

    return () => {
      if (unlistenProg) unlistenProg();
      if (unlistenTool) unlistenTool();
    };
  }, []);

  const platformBadge = useMemo(() => detectPlatformBadge(url), [url]);

  const handleInstallTools = async () => {
    if (!isTauri()) return;
    setInstallingTools(true);
    setToolInstallMsg('Altyapı indiriliyor...');
    setInspectError(null);
    try {
      const res = await invoke<MediaToolsStatus>('install_media_tools');
      setTools(res);
      setOutputDir((prev) => prev || res.default_download_dir);
      setFeedback('yt-dlp ve FFmpeg başarıyla kuruldu.');
    } catch (err) {
      setInspectError(String(err));
      invoke<MediaToolsStatus>('check_media_tools')
        .then((res) => setTools(res))
        .catch(() => {});
    } finally {
      setInstallingTools(false);
    }
  };

  const handleInspect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!url.trim()) return;
    if (!isTauri()) {
      setInspectError('Medya indirme motoru masaüstü uygulamasında çalışır.');
      return;
    }

    setInspecting(true);
    setInspectError(null);
    setMediaInfo(null);
    setProgress(null);

    try {
      const info = await invoke<MediaInspectResult>('inspect_media_url', { url: url.trim() });
      setMediaInfo(info);
    } catch (err) {
      setInspectError(String(err));
    } finally {
      setInspecting(false);
    }
  };

  const handleStartDownload = async () => {
    if (!isTauri()) return;
    const targetUrl = mediaInfo?.webpage_url || url.trim();
    if (!targetUrl) return;

    const id = `dl-${Date.now()}`;
    const chosenQuality = mode === 'audio_only' ? audioQuality : videoQuality;
    setDownloading(true);
    setInspectError(null);
    setProgress({
      id,
      percent: 0,
      speed: '',
      eta: '',
      status: 'downloading',
      file_path: null,
      error: null,
    });

    try {
      const result = await invoke<MediaDownloadProgress>('download_media', {
        request: {
          id,
          url: targetUrl,
          mode,
          quality: chosenQuality,
          strip_metadata: stripMetadata,
          output_dir: outputDir.trim() || null,
        },
      });
      setProgress(result);
      if (result.file_path) {
        setHistory((prev) => [
          {
            id,
            title: mediaInfo?.title || targetUrl,
            platform: mediaInfo?.platform || platformBadge || 'Web',
            mode,
            quality: chosenQuality,
            strippedMetadata: stripMetadata,
            filePath: result.file_path!,
            completedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setFeedback('İndirme tamamlandı.');
    } catch (err) {
      setInspectError(String(err));
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenPath = async (filePath: string, reveal: boolean) => {
    if (!isTauri()) return;
    try {
      await invoke('open_media_path', { path: filePath, reveal });
    } catch (err) {
      setInspectError(String(err));
    }
  };

  const videoQualityOptions = [
    { id: 'best', label: 'En İyi Kalite' },
    { id: '2160', label: '4K (2160p)' },
    { id: '1080', label: '1080p Full HD' },
    { id: '720', label: '720p HD' },
    { id: '480', label: '480p' },
    { id: '360', label: '360p' },
  ];

  const audioQualityOptions = [
    { id: '320k', label: '320 kbps (En İyi MP3)' },
    { id: '192k', label: '192 kbps (Dengeli)' },
    { id: '128k', label: '128 kbps (Kompakt)' },
  ];

  return (
    <div className={styles.container}>
      <PageHeader
        title="Medya İndirici"
        subtitle="YouTube, Instagram, Facebook ve diğer kaynaklardan video veya müzik indir; kalite seç ve meta veriyi tek tıkla temizle."
        icon={<Download size={18} />}
        actions={
          outputDir ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<FolderOpen size={14} />}
              onClick={() => handleOpenPath(outputDir, false)}
            >
              İndirilenler Klasörü
            </Button>
          ) : null
        }
      />

      {tools && (!tools.yt_dlp_ready || !tools.ffmpeg_ready) && (
        <div className={styles.setupCard}>
          <div className={styles.setupCopy}>
            <span className={styles.setupIcon}>
              <Wrench size={18} />
            </span>
            <div>
              <div className={styles.setupTitle}>
                İndirme Altyapısı Hazır Değil ({!tools.yt_dlp_ready ? 'yt-dlp' : 'FFmpeg'} eksik)
              </div>
              <div className={styles.setupDesc}>
                {installingTools
                  ? toolInstallMsg || 'Kuruluyor...'
                  : '1080p/4K birleştirme, MP3 dönüştürme ve meta veri silme için tek tıkla otomatik kurulum yapabilirsin.'}
              </div>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleInstallTools}
            disabled={installingTools}
            icon={installingTools ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={14} />}
          >
            {installingTools ? 'Kuruluyor...' : 'Altyapıyı Otomatik Kur'}
          </Button>
        </div>
      )}

      <form className={styles.urlComposer} onSubmit={handleInspect}>
        <Link2 size={17} className={styles.urlIcon} />
        <input
          type="url"
          className={styles.urlInput}
          placeholder="YouTube, Instagram Reels/Post veya Facebook video bağlantısını yapıştır..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        {platformBadge && <span className={styles.platformTag}>{platformBadge}</span>}
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={!url.trim() || inspecting || downloading}
          icon={inspecting ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} />}
        >
          {inspecting ? 'Çözümleniyor...' : 'Analiz Et'}
        </Button>
      </form>

      <div className={styles.supportedHint}>
        <span>Desteklenenler: YouTube · Instagram · Facebook · TikTok · X</span>
        {tools?.yt_dlp_ready && tools?.ffmpeg_ready && (
          <span style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <CheckCircle2 size={12} /> Motor & FFmpeg Hazır
          </span>
        )}
      </div>

      {inspectError && <div className={styles.errorBox}>{inspectError}</div>}

      {(mediaInfo || url.trim()) && (
        <div className={styles.studioGrid}>
          <Card padding="md" className={styles.previewCard}>
            {mediaInfo ? (
              <>
                {mediaInfo.thumbnail && (
                  <div className={styles.thumbWrap}>
                    <img src={mediaInfo.thumbnail} alt={mediaInfo.title} className={styles.thumbImg} />
                    {mediaInfo.duration_seconds && (
                      <span className={styles.durationPill}>{formatDuration(mediaInfo.duration_seconds)}</span>
                    )}
                  </div>
                )}
                <div className={styles.mediaTitle}>{mediaInfo.title}</div>
                <div className={styles.mediaMeta}>
                  <span className={styles.platformTag}>{mediaInfo.platform}</span>
                  <span>{mediaInfo.uploader}</span>
                </div>
              </>
            ) : (
              <div style={{ padding: '24px 8px', color: 'var(--text-tertiary)', fontSize: 13, textAlign: 'center' }}>
                Video önizlemesi için <b>Analiz Et</b> butonuna tıklayabilir veya doğrudan aşağıdaki ayarlarla indirebilirsin.
              </div>
            )}
          </Card>

          <Card padding="md" className={styles.optionsCard}>
            <div className={styles.optionBlock}>
              <span className={styles.optionLabel}>İndirme Modu</span>
              <SegmentedControl
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'video_audio', label: 'Video + Ses', icon: <Film size={13} /> },
                  { value: 'audio_only', label: 'Sadece Müzik', icon: <Music size={13} /> },
                  { value: 'video_only', label: 'Sessiz Video', icon: <VideoOff size={13} /> },
                ]}
              />
            </div>

            <div className={styles.optionBlock}>
              <span className={styles.optionLabel}>
                {mode === 'audio_only' ? 'Ses Kalitesi (MP3)' : 'Video Kalitesi'}
              </span>
              <div className={styles.qualityGrid}>
                {(mode === 'audio_only' ? audioQualityOptions : videoQualityOptions).map((q) => {
                  const isActive =
                    mode === 'audio_only' ? audioQuality === q.id : videoQuality === q.id;
                  const heightNum = Number(q.id);
                  const available =
                    mode === 'audio_only' ||
                    q.id === 'best' ||
                    !mediaInfo?.available_heights?.length ||
                    mediaInfo.available_heights.some((h) => h >= heightNum);

                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`${styles.qualityPill} ${isActive ? styles.qualityPillActive : ''}`}
                      onClick={() =>
                        mode === 'audio_only' ? setAudioQuality(q.id) : setVideoQuality(q.id)
                      }
                      style={{ opacity: available ? 1 : 0.45 }}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.toggleRow}>
              <div className={styles.toggleCopy}>
                <span className={styles.toggleTitle}>
                  <ShieldCheck size={14} style={{ color: 'var(--accent)' }} />
                  Meta Verisini Sil (EXIF / ID3 Temizliği)
                </span>
                <span className={styles.toggleDesc}>
                  Başlık, kanal, bölüm ve gömülü tüm kaynak etiketlerini dosyadan temizler.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={stripMetadata}
                className={`${styles.switchBtn} ${stripMetadata ? styles.switchBtnOn : ''}`}
                onClick={() => setStripMetadata((prev) => !prev)}
              >
                <div className={styles.switchThumb} />
              </button>
            </div>

            <div className={styles.optionBlock}>
              <span className={styles.optionLabel}>Kayıt Klasörü</span>
              <div className={styles.folderRow}>
                <input
                  type="text"
                  className={styles.folderInput}
                  value={outputDir}
                  onChange={(e) => setOutputDir(e.target.value)}
                  placeholder="İndirme klasörü yolu..."
                />
              </div>
            </div>

            {progress && (
              <div className={styles.progressWrap}>
                <div className={styles.progressHeader}>
                  <span>
                    {progress.status === 'done'
                      ? 'Tamamlandı'
                      : progress.status === 'processing'
                        ? 'İşleniyor / Birleştiriliyor...'
                        : `İndiriliyor %${Math.round(progress.percent)}`}
                  </span>
                  <span>
                    {[progress.speed, progress.eta ? `ETA ${progress.eta}` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                  />
                </div>
              </div>
            )}

            <Button
              variant="primary"
              size="md"
              onClick={handleStartDownload}
              disabled={downloading || !url.trim() || !tools?.yt_dlp_ready}
              icon={
                downloading ? (
                  <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <Download size={15} />
                )
              }
            >
              {downloading
                ? 'İndiriliyor...'
                : mode === 'audio_only'
                  ? 'MP3 Müzik Olarak İndir'
                  : 'Videoyu İndir'}
            </Button>
          </Card>
        </div>
      )}

      {history.length > 0 && (
        <section className={styles.historySection}>
          <div className={styles.historyHeader}>
            <span>Son İndirilenler ({history.length})</span>
            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setHistory([])}>
              Geçmişi Temizle
            </Button>
          </div>
          {history.map((item) => (
            <div key={item.id} className={styles.historyItem}>
              <div className={styles.historyInfo}>
                <span className={styles.historyTitle}>{item.title}</span>
                <span className={styles.historyMeta}>
                  {item.platform} ·{' '}
                  {item.mode === 'audio_only'
                    ? 'MP3 Müzik'
                    : item.mode === 'video_only'
                      ? 'Sessiz Video'
                      : 'Video + Ses'}{' '}
                  · {item.quality}
                  {item.strippedMetadata ? ' · Meta veri temizlendi' : ''}
                </span>
              </div>
              <div className={styles.historyActions}>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FolderOpen size={13} />}
                  onClick={() => handleOpenPath(item.filePath, true)}
                >
                  Klasörde Göster
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<ExternalLink size={13} />}
                  onClick={() => handleOpenPath(item.filePath, false)}
                >
                  Aç
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
