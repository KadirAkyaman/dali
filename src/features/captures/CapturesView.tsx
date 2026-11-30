import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Camera,
  Copy,
  Edit2,
  FolderOpen,
  Loader2,
  ScanText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ScreenCaptureItem } from '../../types/clipboardCapture';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { Project } from '../../types/project';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import styles from './CapturesView.module.css';

interface CapturesViewProps {
  embeddedProjectId?: string;
  openCaptureId?: string | null;
  onCaptureOpened?: () => void;
}

const projectRepo = new LocalProjectRepository();

export const CapturesView: React.FC<CapturesViewProps> = ({ embeddedProjectId, openCaptureId, onCaptureOpened }) => {
  const { setFeedback } = useTasks();
  const [captures, setCaptures] = useState<ScreenCaptureItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [imageCache, setImageCache] = useState<Record<string, string>>({});

  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string>(
    embeddedProjectId || 'all'
  );
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [lightboxItem, setLightboxItem] = useState<ScreenCaptureItem | null>(null);
  const [lightboxOcrText, setLightboxOcrText] = useState<string | null>(null);
  const [lightboxOcrBusy, setLightboxOcrBusy] = useState(false);
  const [editingItem, setEditingItem] = useState<ScreenCaptureItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editSection, setEditSection] = useState('');

  useEffect(() => {
    if (embeddedProjectId) {
      setSelectedProjectFilter(embeddedProjectId);
      setSelectedSection('all');
    }
  }, [embeddedProjectId]);

  const loadData = useCallback(async () => {
    setProjects(projectRepo.getProjects());
    if (!isTauri()) return;
    try {
      const list = await invoke<ScreenCaptureItem[]>('get_screen_captures');
      setCaptures(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen('dali://captures-updated', () => {
      loadData();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadData]);

  useEffect(() => {
    if (!isTauri()) return;
    for (const item of captures) {
      if (!imageCache[item.id]) {
        invoke<string>('get_capture_image_data', { path: item.image_path })
          .then((url) => {
            setImageCache((prev) => ({ ...prev, [item.id]: url }));
          })
          .catch(() => {});
      }
    }
  }, [captures, imageCache]);

  useEffect(() => {
    if (!openCaptureId) return;
    const item = captures.find((capture) => capture.id === openCaptureId);
    if (!item) return;
    setSelectedProjectFilter('all');
    setSelectedSection('all');
    setSearch('');
    setLightboxOcrText(null);
    setLightboxItem(item);
    onCaptureOpened?.();
  }, [openCaptureId, captures, onCaptureOpened]);

  const projectsById = useMemo(() => {
    const map: Record<string, Project> = {};
    for (const p of projects) map[p.id] = p;
    return map;
  }, [projects]);

  const projectFiltered = useMemo(() => {
    return captures.filter((c) => {
      if (selectedProjectFilter === 'all') return true;
      if (selectedProjectFilter === 'general') return !c.project_id;
      return c.project_id === selectedProjectFilter;
    });
  }, [captures, selectedProjectFilter]);

  const sections = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of projectFiltered) {
      const sec = c.section || 'Genel';
      map.set(sec, (map.get(sec) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [projectFiltered]);

  const filteredCaptures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projectFiltered.filter((c) => {
      if (selectedSection !== 'all' && (c.section || 'Genel') !== selectedSection) {
        return false;
      }
      if (q) {
        const hay = `${c.title} ${c.notes} ${c.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectFiltered, selectedSection, search]);

  const handleTakeScreenshot = async () => {
    if (!isTauri()) {
      setFeedback('Ekran görüntüsü yakalama masaüstü uygulamasında çalışır.');
      return;
    }
    try {
      await invoke('trigger_screen_capture');
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const handleCopyCapture = async (item: ScreenCaptureItem) => {
    if (!isTauri()) return;
    try {
      await invoke('copy_capture_to_clipboard', { path: item.image_path });
      setFeedback('Ekran görüntüsü panoya kopyalandı.');
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const handleDeleteCapture = async (id: string) => {
    if (!isTauri()) return;
    try {
      const updated = await invoke<ScreenCaptureItem[]>('delete_screen_capture', { id });
      setCaptures(updated);
      setFeedback('Ekran görüntüsü silindi.');
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const handleRunLightboxOcr = async (item: ScreenCaptureItem) => {
    if (!isTauri() || lightboxOcrBusy) return;
    setLightboxOcrBusy(true);
    try {
      const res = await invoke<{ text: string; language: string; line_count: number }>(
        'run_windows_ocr',
        {
          request: {
            image_path: item.image_path,
            image_base64: null,
          },
        }
      );
      setLightboxOcrText(res.text || '(Görselde metin bulunamadı)');
    } catch (err) {
      setFeedback(String(err));
    } finally {
      setLightboxOcrBusy(false);
    }
  };

  const openEditModal = (item: ScreenCaptureItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditNotes(item.notes);
    setEditProjectId(item.project_id || '');
    setEditSection(item.section || 'Genel');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !isTauri()) return;
    try {
      const updated = await invoke<ScreenCaptureItem[]>('update_screen_capture', {
        request: {
          id: editingItem.id,
          title: editTitle.trim() || 'Ekran Yakalaması',
          notes: editNotes.trim(),
          project_id: editProjectId || null,
          section: editSection.trim() || 'Genel',
        },
      });
      setCaptures(updated);
      setEditingItem(null);
      setFeedback('Ekran görüntüsü güncellendi.');
    } catch (err) {
      setFeedback(String(err));
    }
  };

  return (
    <div className={styles.container}>
      {!embeddedProjectId && (
        <PageHeader
          title="Ekran Yakalamaları & Kurum Arşivi"
          subtitle="Ctrl+P ile ekran görüntüsü al, çizim/sansür ekle ve proje içindeki ilgili bölüme kaydet."
          icon={<Camera size={18} />}
          actions={
            <Button
              size="sm"
              variant="primary"
              icon={<Camera size={14} />}
              onClick={handleTakeScreenshot}
            >
              Ekran Görüntüsü Al (Ctrl+P)
            </Button>
          }
        />
      )}

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Başlık, bölüm veya notlarda ara..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className={styles.clearBtn} onClick={() => setSearch('')}>
              <X size={13} />
            </button>
          )}
        </div>

        {!embeddedProjectId && (
          <select
            className={styles.projectSelect}
            value={selectedProjectFilter}
            onChange={(e) => {
              setSelectedProjectFilter(e.target.value);
              setSelectedSection('all');
            }}
          >
            <option value="all">Tüm Projeler ({captures.length})</option>
            <option value="general">Genel Arşiv</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        {embeddedProjectId && (
          <Button
            size="sm"
            variant="primary"
            icon={<Camera size={13} />}
            onClick={handleTakeScreenshot}
          >
            Yeni Yakala (Ctrl+P)
          </Button>
        )}
      </div>

      {sections.length > 0 && (
        <div className={styles.sectionBar}>
          <button
            type="button"
            className={`${styles.sectionPill} ${selectedSection === 'all' ? styles.sectionPillActive : ''}`}
            onClick={() => setSelectedSection('all')}
          >
            Tümü ({projectFiltered.length})
          </button>
          {sections.map(([sec, count]) => (
            <button
              key={sec}
              type="button"
              className={`${styles.sectionPill} ${selectedSection === sec ? styles.sectionPillActive : ''}`}
              onClick={() => setSelectedSection(sec)}
            >
              <FolderOpen size={11} />
              {sec} ({count})
            </button>
          ))}
        </div>
      )}

      {filteredCaptures.length === 0 ? (
        <EmptyState
          icon={<Camera size={20} />}
          title="Bu bölümde henüz ekran görüntüsü yok"
          description="Ctrl+P kısayoluna basarak ekrandan alan seçebilir, şekil/yazı/sansür ekleyip doğrudan bu projenin bölümüne kaydedebilirsin."
          action={
            <Button size="sm" variant="primary" icon={<Camera size={13} />} onClick={handleTakeScreenshot}>
              Ekran Görüntüsü Al (Ctrl+P)
            </Button>
          }
        />
      ) : (
        <div className={styles.grid}>
          {filteredCaptures.map((item) => {
            const proj = item.project_id ? projectsById[item.project_id] : null;
            const imgSrc = imageCache[item.id];
            return (
              <div key={item.id} className={styles.card}>
                <button
                  type="button"
                  className={styles.thumbBtn}
                  onClick={() => setLightboxItem(item)}
                >
                  {imgSrc ? (
                    <img src={imgSrc} alt={item.title} className={styles.thumbImg} />
                  ) : (
                    <div className={styles.thumbPlaceholder}>Yükleniyor...</div>
                  )}
                  <span className={styles.sectionBadge}>{item.section || 'Genel'}</span>
                </button>

                <div className={styles.cardBody}>
                  <div className={styles.cardTitle}>{item.title}</div>
                  {item.notes && <div className={styles.cardNotes}>{item.notes}</div>}
                  <div className={styles.cardMeta}>
                    {!embeddedProjectId && (
                      <span
                        className={styles.projTag}
                        style={{ color: proj?.color || 'var(--text-secondary)' }}
                      >
                        {proj ? proj.name : 'Genel Arşiv'}
                      </span>
                    )}
                    <span>{new Date(item.created_at).toLocaleDateString('tr-TR')}</span>
                    <span>
                      {item.width}×{item.height}
                    </span>
                  </div>
                </div>

                <div className={styles.cardActions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Copy size={12} />}
                    onClick={() => handleCopyCapture(item)}
                  >
                    Kopyala
                  </Button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => openEditModal(item)}
                    title="Düzenle / Bölüm Değiştir"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => handleDeleteCapture(item.id)}
                    title="Sil"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(lightboxItem)}
        onClose={() => {
          setLightboxItem(null);
          setLightboxOcrText(null);
        }}
        title={lightboxItem ? `${lightboxItem.title} · ${lightboxItem.section}` : ''}
        size="lg"
      >
        {lightboxItem && (
          <div className={styles.lightboxBody}>
            {imageCache[lightboxItem.id] && (
              <img
                src={imageCache[lightboxItem.id]}
                alt={lightboxItem.title}
                className={styles.lightboxImg}
              />
            )}
            {lightboxItem.notes && <p className={styles.lightboxNotes}>{lightboxItem.notes}</p>}
            {lightboxOcrText !== null && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <textarea
                  className={styles.formInput}
                  rows={5}
                  value={lightboxOcrText}
                  onChange={(e) => setLightboxOcrText(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Copy size={12} />}
                    onClick={() => {
                      navigator.clipboard.writeText(lightboxOcrText);
                      setFeedback('OCR metni panoya kopyalandı.');
                    }}
                  >
                    Okunan Metni Kopyala
                  </Button>
                </div>
              </div>
            )}
            <div className={styles.lightboxFooter}>
              <Button
                size="sm"
                variant="secondary"
                disabled={lightboxOcrBusy}
                icon={
                  lightboxOcrBusy ? (
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <ScanText size={13} />
                  )
                }
                onClick={() => handleRunLightboxOcr(lightboxItem)}
              >
                {lightboxOcrBusy ? 'Okunuyor...' : 'Yazıyı Oku (OCR)'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<Copy size={13} />}
                onClick={() => handleCopyCapture(lightboxItem)}
              >
                Görseli Kopyala
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Edit2 size={13} />}
                onClick={() => {
                  const target = lightboxItem;
                  setLightboxItem(null);
                  openEditModal(target);
                }}
              >
                Düzenle
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Ekran Görüntüsünü Düzenle"
      >
        <form onSubmit={handleSaveEdit} className={styles.editForm}>
          <label className={styles.formField}>
            <span>Başlık</span>
            <input
              type="text"
              className={styles.formInput}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </label>
          <div className={styles.formRow}>
            <label className={styles.formField}>
              <span>Proje / Kurum</span>
              <select
                className={styles.formInput}
                value={editProjectId}
                onChange={(e) => setEditProjectId(e.target.value)}
              >
                <option value="">Genel Arşiv</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.formField}>
              <span>Bölüm</span>
              <input
                type="text"
                className={styles.formInput}
                value={editSection}
                onChange={(e) => setEditSection(e.target.value)}
              />
            </label>
          </div>
          <label className={styles.formField}>
            <span>Not</span>
            <textarea
              className={styles.formInput}
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </label>
          <div className={styles.editActions}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditingItem(null)}>
              İptal
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Kaydet
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
