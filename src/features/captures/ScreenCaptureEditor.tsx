import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  ArrowUpRight,
  Check,
  Copy,
  Crop,
  EyeOff,
  FileText,
  Loader2,
  Maximize2,
  Pencil,
  RotateCcw,
  ScanText,
  Square,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { PendingScreenCapture, ScreenCaptureItem } from '../../types/clipboardCapture';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { persistCollection } from '../../services/storageBridge';
import { Project } from '../../types/project';
import styles from './ScreenCaptureEditor.module.css';
import { ModernSelect } from '../../components/ui/ModernSelect';

type ToolKind = 'crop' | 'arrow' | 'rect' | 'pen' | 'text' | 'blur';

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Annotation =
  | { id: string; kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string; stroke: number }
  | { id: string; kind: 'rect'; x: number; y: number; w: number; h: number; color: string; stroke: number }
  | { id: string; kind: 'pen'; points: Array<{ x: number; y: number }>; color: string; stroke: number }
  | { id: string; kind: 'text'; x: number; y: number; text: string; color: string; size: number }
  | { id: string; kind: 'blur'; x: number; y: number; w: number; h: number };

const COLORS = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#ffffff', '#111827'];
const projectRepo = new LocalProjectRepository();

export const ScreenCaptureEditor: React.FC = () => {
  const [capture, setCapture] = useState<PendingScreenCapture | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [existingCaptures, setExistingCaptures] = useState<ScreenCaptureItem[]>([]);

  const [tool, setTool] = useState<ToolKind>('crop');
  const [color, setColor] = useState<string>('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);

  const [selection, setSelection] = useState<RectBox | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [draftAnn, setDraftAnn] = useState<Annotation | null>(null);
  const [pendingText, setPendingText] = useState<{ x: number; y: number; value: string } | null>(null);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [section, setSection] = useState<string>('Genel');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [ocrLang, setOcrLang] = useState<string>('');
  const [ocrCopied, setOcrCopied] = useState(false);
  const [ocrSavedNote, setOcrSavedNote] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const loadInitialData = useCallback(async () => {
    setProjects(projectRepo.getProjects().filter((p) => !p.archived));
    if (!isTauri()) return;
    try {
      const [pending, caps] = await Promise.all([
        invoke<PendingScreenCapture | null>('get_pending_screen_capture'),
        invoke<ScreenCaptureItem[]>('get_screen_captures'),
      ]);
      if (pending) setCapture(pending);
      setExistingCaptures(caps);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadInitialData();
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen<PendingScreenCapture>('dali://screen-captured', (ev) => {
      setCapture(ev.payload);
      setSelection(null);
      setAnnotations([]);
      setDraftAnn(null);
      setPendingText(null);
      setTool('crop');
      setTitle('');
      setNotes('');
      setSaving(false);
      setSaveError(null);
      setOcrLoading(false);
      setOcrText(null);
      setOcrLang('');
      setOcrCopied(false);
      setOcrSavedNote(false);
      loadInitialData();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadInitialData]);

  const resetEditorState = useCallback(() => {
    setSelection(null);
    setAnnotations([]);
    setDraftAnn(null);
    setPendingText(null);
    setTool('crop');
    setTitle('');
    setNotes('');
    setSaving(false);
    setSaveError(null);
    setOcrLoading(false);
    setOcrText(null);
    setOcrLang('');
    setOcrCopied(false);
    setOcrSavedNote(false);
  }, []);

  const handleClose = useCallback(async () => {
    resetEditorState();
    if (isTauri()) {
      await invoke('close_screen_capture_window').catch(() => {});
    }
  }, [resetEditorState]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingText) {
          setPendingText(null);
        } else {
          handleClose();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setAnnotations((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, pendingText]);

  const availableSections = useMemo(() => {
    const set = new Set<string>(['Genel', 'Kurum Belgeleri', 'Sözleşmeler', 'Hata Ekranları']);
    for (const c of existingCaptures) {
      if ((!projectId && !c.project_id) || (projectId && c.project_id === projectId)) {
        if (c.section) set.add(c.section);
      }
    }
    return Array.from(set);
  }, [existingCaptures, projectId]);

  const drawAnnotationOnCtx = (
    ctx: CanvasRenderingContext2D,
    ann: Annotation,
    sourceImg: HTMLImageElement | null,
    scaleX = 1,
    scaleY = 1,
    offsetX = 0,
    offsetY = 0
  ) => {
    ctx.save();
    if (ann.kind === 'rect') {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.stroke * scaleX;
      ctx.strokeRect(
        (ann.x - offsetX) * scaleX,
        (ann.y - offsetY) * scaleY,
        ann.w * scaleX,
        ann.h * scaleY
      );
    } else if (ann.kind === 'arrow') {
      const x1 = (ann.x1 - offsetX) * scaleX;
      const y1 = (ann.y1 - offsetY) * scaleY;
      const x2 = (ann.x2 - offsetX) * scaleX;
      const y2 = (ann.y2 - offsetY) * scaleY;
      const headLen = (12 + ann.stroke * 2) * scaleX;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.strokeStyle = ann.color;
      ctx.fillStyle = ann.color;
      ctx.lineWidth = ann.stroke * scaleX;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (ann.kind === 'pen') {
      if (ann.points.length > 1) {
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = ann.stroke * scaleX;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo((ann.points[0].x - offsetX) * scaleX, (ann.points[0].y - offsetY) * scaleY);
        for (let i = 1; i < ann.points.length; i += 1) {
          ctx.lineTo((ann.points[i].x - offsetX) * scaleX, (ann.points[i].y - offsetY) * scaleY);
        }
        ctx.stroke();
      }
    } else if (ann.kind === 'text') {
      ctx.font = `700 ${Math.round(ann.size * scaleX)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(ann.text, (ann.x - offsetX) * scaleX + 1, (ann.y - offsetY) * scaleY + 1);
      ctx.fillStyle = ann.color;
      ctx.fillText(ann.text, (ann.x - offsetX) * scaleX, (ann.y - offsetY) * scaleY);
    } else if (ann.kind === 'blur') {
      const rx = (ann.x - offsetX) * scaleX;
      const ry = (ann.y - offsetY) * scaleY;
      const rw = Math.max(1, ann.w * scaleX);
      const rh = Math.max(1, ann.h * scaleY);
      if (sourceImg) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        ctx.filter = 'blur(10px)';
        ctx.drawImage(
          sourceImg,
          -offsetX * scaleX,
          -offsetY * scaleY,
          window.innerWidth * scaleX,
          window.innerHeight * scaleY
        );
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(rx, ry, rw, rh);
    }
    ctx.restore();
  };

  // Render overlay canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dim non-selected area
    ctx.fillStyle = 'rgba(6, 8, 14, 0.56)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (selection && selection.w > 4 && selection.h > 4) {
      ctx.clearRect(selection.x, selection.y, selection.w, selection.h);
      for (const ann of annotations) {
        drawAnnotationOnCtx(ctx, ann, imgRef.current);
      }
      if (draftAnn) {
        drawAnnotationOnCtx(ctx, draftAnn, imgRef.current);
      }
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      ctx.strokeRect(selection.x, selection.y, selection.w, selection.h);
    } else if (draftAnn && tool === 'crop') {
      // ignore
    }
  }, [selection, annotations, draftAnn, tool, capture]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;

    if (tool === 'text') {
      setPendingText({ x, y, value: '' });
      return;
    }

    dragStartRef.current = { x, y };

    if (tool === 'crop') {
      setSelection({ x, y, w: 0, h: 0 });
    } else if (tool === 'pen') {
      setDraftAnn({
        id: `ann-${Date.now()}`,
        kind: 'pen',
        points: [{ x, y }],
        color,
        stroke: strokeWidth,
      });
    } else if (tool === 'arrow') {
      setDraftAnn({
        id: `ann-${Date.now()}`,
        kind: 'arrow',
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        color,
        stroke: strokeWidth,
      });
    } else if (tool === 'rect') {
      setDraftAnn({
        id: `ann-${Date.now()}`,
        kind: 'rect',
        x,
        y,
        w: 0,
        h: 0,
        color,
        stroke: strokeWidth,
      });
    } else if (tool === 'blur') {
      setDraftAnn({
        id: `ann-${Date.now()}`,
        kind: 'blur',
        x,
        y,
        w: 0,
        h: 0,
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    const cx = e.clientX;
    const cy = e.clientY;

    if (tool === 'crop') {
      setSelection({
        x: Math.min(sx, cx),
        y: Math.min(sy, cy),
        w: Math.abs(cx - sx),
        h: Math.abs(cy - sy),
      });
      return;
    }

    if (!draftAnn) return;
    if (draftAnn.kind === 'arrow') {
      setDraftAnn({ ...draftAnn, x2: cx, y2: cy });
    } else if (draftAnn.kind === 'rect' || draftAnn.kind === 'blur') {
      setDraftAnn({
        ...draftAnn,
        x: Math.min(sx, cx),
        y: Math.min(sy, cy),
        w: Math.abs(cx - sx),
        h: Math.abs(cy - sy),
      });
    } else if (draftAnn.kind === 'pen') {
      setDraftAnn({ ...draftAnn, points: [...draftAnn.points, { x: cx, y: cy }] });
    }
  };

  const handleMouseUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;

    if (tool === 'crop') {
      if (selection && (selection.w < 12 || selection.h < 12)) {
        setSelection(null);
      } else if (selection) {
        setTool('arrow');
      }
      return;
    }

    if (draftAnn) {
      setAnnotations((prev) => [...prev, draftAnn]);
      setDraftAnn(null);
    }
  };

  const commitTextAnnotation = () => {
    if (!pendingText || !pendingText.value.trim()) {
      setPendingText(null);
      return;
    }
    setAnnotations((prev) => [
      ...prev,
      {
        id: `ann-${Date.now()}`,
        kind: 'text',
        x: pendingText.x,
        y: pendingText.y,
        text: pendingText.value.trim(),
        color,
        size: 18 + strokeWidth * 2,
      },
    ]);
    setPendingText(null);
  };

  const buildBakedPng = (): { base64: string; width: number; height: number } | null => {
    const img = imgRef.current;
    if (!img || !capture) return null;
    const cropBox =
      selection && selection.w > 10 && selection.h > 10
        ? selection
        : { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };

    const scaleX = img.naturalWidth / window.innerWidth;
    const scaleY = img.naturalHeight / window.innerHeight;

    const outW = Math.max(1, Math.round(cropBox.w * scaleX));
    const outH = Math.max(1, Math.round(cropBox.h * scaleY));

    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const ctx = off.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(
      img,
      cropBox.x * scaleX,
      cropBox.y * scaleY,
      cropBox.w * scaleX,
      cropBox.h * scaleY,
      0,
      0,
      outW,
      outH
    );

    for (const ann of annotations) {
      drawAnnotationOnCtx(ctx, ann, img, scaleX, scaleY, cropBox.x, cropBox.y);
    }

    return {
      base64: off.toDataURL('image/png'),
      width: outW,
      height: outH,
    };
  };

  const handleSave = async () => {
    if (!isTauri() || saving) return;
    const baked = buildBakedPng();
    if (!baked) return;
    setSaving(true);
    setSaveError(null);
    try {
      await invoke('save_screen_capture', {
        request: {
          title: title.trim() || 'Ekran Yakalaması',
          notes: notes.trim(),
          project_id: projectId || null,
          section: section.trim() || 'Genel',
          image_base64: baked.base64,
          width: baked.width,
          height: baked.height,
        },
      });
      await handleClose();
    } catch (err) {
      setSaving(false);
      setSaveError(String(err));
    }
  };

  const handleCopyOnly = async () => {
    const baked = buildBakedPng();
    if (!baked) return;
    try {
      const res = await fetch(baked.base64);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      await handleClose();
    } catch {
      await handleClose();
    }
  };

  const handleRunOcr = async () => {
    if (!isTauri() || ocrLoading) return;
    const baked = buildBakedPng();
    if (!baked) return;
    setOcrLoading(true);
    setSaveError(null);
    setOcrCopied(false);
    setOcrSavedNote(false);
    try {
      const res = await invoke<{ text: string; language: string; line_count: number }>(
        'run_windows_ocr',
        {
          request: {
            image_path: null,
            image_base64: baked.base64,
          },
        }
      );
      setOcrText(res.text || '(Görselde okunabilir metin bulunamadı)');
      setOcrLang(res.language || 'tr-TR');
    } catch (err) {
      setSaveError(String(err));
    } finally {
      setOcrLoading(false);
    }
  };

  const handleCopyOcrText = async () => {
    if (!ocrText) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setOcrCopied(true);
      window.setTimeout(() => setOcrCopied(false), 1400);
    } catch {
      // ignore
    }
  };

  const handleAppendOcrToNotes = () => {
    if (!ocrText) return;
    setNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${ocrText}` : ocrText));
  };

  const handleSaveOcrAsDaliNote = () => {
    if (!ocrText) return;
    try {
      const raw = localStorage.getItem('dali_notes_collection');
      const list = raw ? JSON.parse(raw) : [];
      const now = new Date().toISOString();
      const newNote = {
        id: `note-ocr-${Date.now()}`,
        title: title.trim() || `OCR Metni (${new Date().toLocaleDateString('tr-TR')})`,
        content: ocrText,
        pinned: false,
        tags: ['ocr', section.trim() || 'genel'],
        created_at: now,
        updated_at: now,
      };
      const updated = [newNote, ...(Array.isArray(list) ? list : [])];
      localStorage.setItem('dali_notes_collection', JSON.stringify(updated));
      persistCollection('dali_notes_collection', updated);
      setOcrSavedNote(true);
    } catch {
      // ignore
    }
  };

  const hasSelection = Boolean(selection && selection.w > 10 && selection.h > 10);

  return (
    <div className={styles.root}>
      {capture && (
        <img
          ref={imgRef}
          src={capture.data_url}
          alt="Ekran yakalama"
          className={styles.bgImage}
          draggable={false}
        />
      )}

      <canvas
        ref={canvasRef}
        className={styles.canvas}
        style={{ cursor: tool === 'text' ? 'text' : 'crosshair' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      />

      {!hasSelection && (
        <div className={styles.topHintBar}>
          <span>Ekran üzerinde kaydetmek istediğin alanı sürükleyip seç</span>
          <button
            type="button"
            className={styles.hintBtn}
            onClick={() =>
              setSelection({
                x: 0,
                y: 0,
                w: window.innerWidth,
                h: window.innerHeight,
              })
            }
          >
            <Maximize2 size={13} /> Tam Ekranı Seç
          </button>
          <button type="button" className={styles.hintBtn} onClick={handleClose}>
            <X size={13} /> İptal (Esc)
          </button>
        </div>
      )}

      {pendingText && (
        <input
          type="text"
          autoFocus
          className={styles.floatingTextInput}
          style={{ left: pendingText.x, top: pendingText.y - 16, color }}
          placeholder="Yazı yaz (Enter)..."
          value={pendingText.value}
          onChange={(e) => setPendingText({ ...pendingText, value: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitTextAnnotation();
            if (e.key === 'Escape') setPendingText(null);
          }}
          onBlur={commitTextAnnotation}
        />
      )}

      {hasSelection && (
        <>
          <div className={styles.toolbar}>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'crop' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('crop')}
              title="Alanı Yeniden Seç"
            >
              <Crop size={15} />
            </button>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'arrow' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('arrow')}
              title="Ok Çiz"
            >
              <ArrowUpRight size={15} />
            </button>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'rect' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('rect')}
              title="Dikdörtgen"
            >
              <Square size={15} />
            </button>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'pen' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('pen')}
              title="Serbest Çizim"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'text' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('text')}
              title="Yazı Ekle"
            >
              <Type size={15} />
            </button>
            <button
              type="button"
              className={`${styles.toolBtn} ${tool === 'blur' ? styles.toolBtnActive : ''}`}
              onClick={() => setTool('blur')}
              title="Sansür / Bulanıklaştır"
            >
              <EyeOff size={15} />
            </button>

            <div className={styles.sep} />

            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`${styles.colorDot} ${color === c ? styles.colorDotActive : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
                aria-label={`Renk ${c}`}
              />
            ))}

            <div className={styles.sep} />

            {[2, 4, 6].map((s) => (
              <button
                key={s}
                type="button"
                className={`${styles.strokeBtn} ${strokeWidth === s ? styles.toolBtnActive : ''}`}
                onClick={() => setStrokeWidth(s)}
              >
                {s}px
              </button>
            ))}

            <div className={styles.sep} />

            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
              disabled={annotations.length === 0}
              title="Geri Al (Ctrl+Z)"
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setAnnotations([])}
              disabled={annotations.length === 0}
              title="Çizimleri Temizle"
            >
              <RotateCcw size={15} />
            </button>

            <div className={styles.sep} />

            <button
              type="button"
              className={styles.ocrToolBtn}
              onClick={handleRunOcr}
              disabled={ocrLoading}
              title="Seçili Alandaki Yazıyı Oku (Türkçe OCR)"
            >
              {ocrLoading ? (
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <ScanText size={14} />
              )}
              <span>{ocrLoading ? 'Okunuyor...' : 'OCR'}</span>
            </button>
          </div>

          {ocrText !== null && (
            <div className={styles.ocrPanel}>
              <div className={styles.saveHeader}>
                <span>Okunan Metin ({ocrLang || 'tr-TR'})</span>
                <button type="button" className={styles.closeMini} onClick={() => setOcrText(null)}>
                  <X size={14} />
                </button>
              </div>
              <textarea
                className={styles.ocrTextarea}
                rows={7}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
              />
              <div className={styles.ocrActions}>
                <button type="button" className={styles.btnSecondary} onClick={handleAppendOcrToNotes}>
                  Nota Aktar
                </button>
                <button type="button" className={styles.btnSecondary} onClick={handleSaveOcrAsDaliNote}>
                  <FileText size={12} /> {ocrSavedNote ? 'Kaydedildi' : 'Notlara Kaydet'}
                </button>
                <button type="button" className={styles.btnPrimary} onClick={handleCopyOcrText}>
                  <Copy size={12} /> {ocrCopied ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
            </div>
          )}

          <div className={styles.savePanel}>
            <div className={styles.saveHeader}>
              <span>Ekran Görüntüsünü Kaydet</span>
              <button type="button" className={styles.closeMini} onClick={handleClose}>
                <X size={14} />
              </button>
            </div>

            <input
              type="text"
              className={styles.input}
              placeholder="Başlık (örn. Kurum Portalı Ekranı)..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <div className={styles.rowTwo}>
              <label className={styles.field}>
                <span>Proje / Kurum</span>
                <ModernSelect
                  fullWidth
                  ariaLabel="Proje veya Kurum"
                  value={projectId}
                  onChange={setProjectId}
                  options={[
                    { value: '', label: 'Genel Arşiv' },
                    ...projects.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </label>

              <label className={styles.field}>
                <span>Bölüm</span>
                <input
                  type="text"
                  className={styles.input}
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  placeholder="Bölüm adı..."
                  list="dali-capture-sections"
                />
                <datalist id="dali-capture-sections">
                  {availableSections.map((sec) => (
                    <option key={sec} value={sec} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className={styles.sectionChips}>
              {availableSections.slice(0, 5).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`${styles.secChip} ${section === sec ? styles.secChipActive : ''}`}
                  onClick={() => setSection(sec)}
                >
                  {sec}
                </button>
              ))}
            </div>

            <textarea
              className={styles.textarea}
              placeholder="İsteğe bağlı not / açıklama..."
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            {saveError && (
              <div style={{ fontSize: 11.5, color: '#fca5a5', background: 'rgba(239,68,68,0.15)', padding: '6px 8px', borderRadius: 6 }}>
                {saveError}
              </div>
            )}

            <div className={styles.saveActions}>
              <button type="button" className={styles.btnSecondary} onClick={handleCopyOnly}>
                <Copy size={13} /> Kopyala
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleSave}
                disabled={saving}
              >
                <Check size={13} /> {saving ? 'Kaydediliyor...' : 'Projeye Kaydet'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
