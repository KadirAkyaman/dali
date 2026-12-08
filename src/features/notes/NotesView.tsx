import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Calendar,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListPlus,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  Plus,
  Printer,
  Quote,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { persistCollection } from '../../services/storageBridge';
import { localClientRepository } from '../../repositories/localClientRepository';
import { DaliNote, NOTE_TEMPLATES, NoteTemplate, SLASH_COMMANDS, SlashCommand } from '../../types/note';
import { formatDisplayDate } from '../../domain/date/dateService';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { AiAssistantDrawer } from '../../components/ai/AiAssistantDrawer';
import { renderMarkdownSafe, toggleMarkdownCheckboxAtIndex } from './markdownEngine';
import styles from './NotesView.module.css';
import { ModernSelect } from '../../components/ui/ModernSelect';

const DEFAULT_INITIAL_NOTES: DaliNote[] = [
  {
    id: 'note-welcome',
    title: 'Günün Planı & Düşünceleri',
    content: `# Günün Planı & Düşünceleri

- [ ] Öncelikli işi tamamla
- [ ] 20 dakika kitap oku
- Toplantı notları: Yeni sürüm ve özellikler incelendi.

> "Zihnini boşalt, düşüncelerine yer aç."

İpucu: Satırın başına **/h1**, **/h2**, **/b** (madde), **/n** (numara) veya **/q** (alıntı) yazarak hızlı blok oluşturabilirsiniz.`,
    dateStr: new Date().toISOString().split('T')[0],
    updatedAt: Date.now(),
    tags: ['planlama'],
    pinned: false,
  },
];

interface NotesViewProps {
  initialNoteId?: string | null;
  onNoteOpened?: () => void;
}

export const NotesView: React.FC<NotesViewProps> = ({ initialNoteId, onNoteOpened }) => {
  const { todayStr, addTask, tasks, projects, settings, setFeedback } = useTasks();
  const { confirm } = useDialog();
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);

  const [notes, setNotes] = useState<DaliNote[]>(() => {
    try {
      const saved = localStorage.getItem('dali_notes_collection');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_INITIAL_NOTES;
    } catch {
      return DEFAULT_INITIAL_NOTES;
    }
  });

  const [activeNoteId, setActiveNoteId] = useState<string>(() => initialNoteId || notes[0]?.id || '');

  useEffect(() => {
    if (!initialNoteId) return;
    if (notes.some((n) => n.id === initialNoteId)) {
      setActiveNoteId(initialNoteId);
      onNoteOpened?.();
    }
  }, [initialNoteId, notes, onNoteOpened]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [candidateLines, setCandidateLines] = useState<{ text: string; selected: boolean }[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const clients = useMemo(() => localClientRepository.getClients(), []);

  useEffect(() => {
    try {
      persistCollection('dali_notes_collection', notes);
    } catch (e) {
      console.error('Notlar kaydedilemedi:', e);
    }
  }, [notes]);

  useEffect(() => {
    const syncHandler = () => {
      try {
        const saved = localStorage.getItem('dali_notes_collection');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) setNotes(parsed);
        }
      } catch {}
    };
    window.addEventListener('dali:storage-synced', syncHandler);
    return () => window.removeEventListener('dali:storage-synced', syncHandler);
  }, []);

  useEffect(() => {
    if (!isExpanded) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isExpanded]);

  const activeNote = notes.find((n) => n.id === activeNoteId) || notes[0];

  const sortedAndFilteredNotes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = !q
      ? notes
      : notes.filter(
          (n) =>
            (n.title && n.title.toLowerCase().includes(q)) ||
            n.content.toLowerCase().includes(q) ||
            (n.tags && n.tags.some((t) => `#${t.toLowerCase()}`.includes(q) || t.toLowerCase().includes(q)))
        );
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [notes, searchQuery]);

  const updateActiveNote = (updates: Partial<DaliNote>) => {
    if (!activeNote) return;
    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, ...updates, updatedAt: Date.now() } : n
      )
    );
  };

  const handleCreateNote = (tpl?: NoteTemplate) => {
    const created: DaliNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: tpl ? tpl.title : 'Yeni Not',
      content: tpl ? tpl.content : '# Yeni Not\n\n',
      dateStr: todayStr,
      updatedAt: Date.now(),
      tags: tpl ? [...tpl.tags] : [],
      pinned: false,
      project_id: null,
      client_id: null,
    };
    setNotes((prev) => [created, ...prev]);
    setActiveNoteId(created.id);
    setIsPreview(false);
  };

  const handleDeleteNote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Notu Sil',
      message: 'Bu not kalıcı olarak silinecek. Devam edilsin mi?',
      confirmLabel: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;

    const remaining = notes.filter((n) => n.id !== id);
    if (remaining.length === 0) {
      const fresh: DaliNote = {
        id: `note-${Date.now()}`,
        title: 'Günlük Not',
        content: '# Günlük Not\n\n',
        dateStr: todayStr,
        updatedAt: Date.now(),
        tags: [],
        pinned: false,
      };
      setNotes([fresh]);
      setActiveNoteId(fresh.id);
    } else {
      setNotes(remaining);
      if (activeNoteId === id) setActiveNoteId(remaining[0].id);
    }
  };

  const handleTogglePin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n))
    );
  };

  const matchingSlashCommands = useMemo(() => {
    if (slashQuery === null) return [];
    const q = slashQuery.toLowerCase();
    return SLASH_COMMANDS.filter(
      (c) => c.command.includes(q) || c.label.toLowerCase().includes(q)
    );
  }, [slashQuery]);

  const handleContentChange = (nextVal: string) => {
    updateActiveNote({ content: nextVal });
    const textarea = textareaRef.current;
    if (!textarea) return;
    const cursorPos = textarea.selectionStart;
    const textBefore = nextVal.slice(0, cursorPos);
    const currentLine = textBefore.split('\n').pop() || '';
    const slashMatch = currentLine.match(/(\/[a-zA-Z0-9]*)$/);
    if (slashMatch) {
      setSlashQuery(slashMatch[1]);
      setSlashIndex(0);
    } else {
      setSlashQuery(null);
    }
  };

  const executeSlashCommand = (cmd: SlashCommand) => {
    const textarea = textareaRef.current;
    if (!textarea || !activeNote) return;

    const cursorPos = textarea.selectionStart;
    const textBefore = activeNote.content.slice(0, cursorPos);
    const textAfter = activeNote.content.slice(cursorPos);
    const lastSlashIdx = textBefore.lastIndexOf('/');
    if (lastSlashIdx === -1) return;

    let insertion = cmd.snippet;
    if (cmd.id === 'time') {
      const now = new Date();
      insertion = `[${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}] `;
    }

    const nextContent = textBefore.slice(0, lastSlashIdx) + insertion + textAfter;
    updateActiveNote({ content: nextContent });
    setSlashQuery(null);

    setTimeout(() => {
      textarea.focus();
      const pos = lastSlashIdx + insertion.length;
      textarea.setSelectionRange(pos, pos);
    }, 0);
  };

  const insertTextAtCursor = (insertText: string) => {
    const textarea = textareaRef.current;
    if (!textarea || !activeNote) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const val = activeNote.content;
    const nextVal = val.substring(0, start) + insertText + val.substring(end);
    updateActiveNote({ content: nextVal });

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + insertText.length, start + insertText.length);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashQuery && matchingSlashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % matchingSlashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev > 0 ? prev - 1 : matchingSlashCommands.length - 1));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        executeSlashCommand(matchingSlashCommands[slashIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashQuery(null);
        return;
      }
    }

    if (e.key === 'Enter' && !slashQuery) {
      const textarea = textareaRef.current;
      if (!textarea || !activeNote) return;

      const cursorPos = textarea.selectionStart;
      const textBefore = activeNote.content.slice(0, cursorPos);
      const currentLine = textBefore.split('\n').pop() || '';

      if (currentLine.startsWith('- [ ] ') && currentLine.length > 6) {
        e.preventDefault();
        insertTextAtCursor('\n- [ ] ');
      } else if (currentLine.startsWith('- ') && currentLine.length > 2) {
        e.preventDefault();
        insertTextAtCursor('\n- ');
      } else if (/^\d+\.\s/.test(currentLine)) {
        const match = currentLine.match(/^(\d+)\.\s/);
        if (match && currentLine.length > match[0].length) {
          e.preventDefault();
          insertTextAtCursor(`\n${parseInt(match[1], 10) + 1}. `);
        }
      }
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote) return;
    const clean = newTag.trim().replace(/^#/, '');
    if (!clean) return;
    const existing = activeNote.tags || [];
    if (!existing.includes(clean)) {
      updateActiveNote({ tags: [...existing, clean] });
    }
    setNewTag('');
  };

  const handleRemoveTag = (tag: string) => {
    if (!activeNote) return;
    updateActiveNote({ tags: (activeNote.tags || []).filter((t) => t !== tag) });
  };

  const handleDownloadMarkdown = () => {
    if (!activeNote) return;
    const safeName = (activeNote.title || 'dali-notu')
      .toLowerCase()
      .replace(/[^a-z0-9ğüşıöç\-\s]/gi, '')
      .trim()
      .replace(/\s+/g, '-');
    const blob = new Blob([activeNote.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName || 'not'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    setIsPreview(true);
    setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    }, 80);
  };

  const handleCopy = async () => {
    if (!activeNote?.content) return;
    try {
      await navigator.clipboard.writeText(activeNote.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const handleOpenConvert = () => {
    if (!activeNote?.content) return;
    const lines = activeNote.content
      .split('\n')
      .map((l) => l.replace(/^[#•\-\*\[\]\s\d\.]+/, '').trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      setFeedback('Dönüştürülecek metin satırı bulunamadı.');
      return;
    }
    setCandidateLines(lines.map((text) => ({ text, selected: true })));
    setIsConvertOpen(true);
  };

  const handleConfirmConvert = async () => {
    for (const item of candidateLines.filter((l) => l.selected)) {
      await addTask({
        title: item.text,
        project_id: activeNote?.project_id || null,
      });
    }
    setIsConvertOpen(false);
    setFeedback('Seçilen satırlar görevlere dönüştürüldü.');
  };

  const handleImportTodayTasks = () => {
    if (!activeNote) return;
    const todayTasks = tasks.filter((t) => t.scheduled_date === todayStr);
    if (todayTasks.length === 0) {
      setFeedback('Bugün için kayıtlı görev bulunmuyor.');
      return;
    }
    const taskLines = todayTasks
      .map((t) => `- [${t.status === 'completed' ? 'x' : ' '}] ${t.title}`)
      .join('\n');
    updateActiveNote({
      content: `${activeNote.content}\n\n### Bugünkü Görevler (${formatDisplayDate(todayStr)})\n${taskLines}\n`,
    });
  };

  const renderedPreviewHtml = useMemo(
    () => (isPreview && activeNote ? renderMarkdownSafe(activeNote.content) : ''),
    [isPreview, activeNote]
  );

  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' && target.getAttribute('data-checkbox-index') !== null) {
      const idx = parseInt(target.getAttribute('data-checkbox-index') || '', 10);
      if (!Number.isNaN(idx) && activeNote) {
        const nextMd = toggleMarkdownCheckboxAtIndex(activeNote.content, idx);
        updateActiveNote({ content: nextMd });
      }
    }
  };

  const charCount = activeNote?.content.length || 0;
  const wordCount = activeNote?.content.trim()
    ? activeNote.content.trim().split(/\s+/).length
    : 0;

  const editorPane = activeNote ? (
    <div className={styles.editorMain}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <button
            type="button"
            className={`${styles.toolBtn} ${!isPreview ? styles.toolBtnActive : ''}`}
            onClick={() => setIsPreview(false)}
          >
            <Edit3 size={13} />
            <span>Yaz</span>
          </button>
          <button
            type="button"
            className={`${styles.toolBtn} ${isPreview ? styles.toolBtnActive : ''}`}
            onClick={() => setIsPreview(true)}
          >
            <Eye size={13} />
            <span>Önizle (GFM)</span>
          </button>

          {!isPreview && (
            <>
              <span className={styles.divider} />
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('# ')} title="Başlık H1">
                <Heading1 size={13} />
              </button>
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('## ')} title="Başlık H2">
                <Heading2 size={13} />
              </button>
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('- ')} title="Madde Listesi">
                <List size={13} />
              </button>
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('1. ')} title="Numaralı Liste">
                <ListOrdered size={13} />
              </button>
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('- [ ] ')} title="Yapılacak Kutusu">
                <CheckSquare size={13} />
              </button>
              <button type="button" className={styles.toolBtn} onClick={() => insertTextAtCursor('> ')} title="Alıntı">
                <Quote size={13} />
              </button>
            </>
          )}
        </div>

        <div className={styles.toolbarRight}>
          <button type="button" className={styles.toolBtn} onClick={handleImportTodayTasks} title="Bugünkü görevleri ekle">
            <Calendar size={13} />
            <span>Görevleri Çek</span>
          </button>
          <button type="button" className={styles.toolBtn} onClick={handleOpenConvert} title="Satırları göreve dönüştür">
            <ListPlus size={13} />
            <span>Göreve Çevir</span>
          </button>
          {settings.ai_settings?.enabled && (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setIsAiDrawerOpen(true)}
              title="AI ile nottan görev maddeleri çıkar"
            >
              <Sparkles size={13} />
              <span>AI Görev Çıkar</span>
            </button>
          )}
          <button type="button" className={styles.toolBtn} onClick={handleDownloadMarkdown} title=".md olarak indir">
            <Download size={13} />
          </button>
          <button type="button" className={styles.toolBtn} onClick={handlePrintPdf} title="Yazdır / PDF">
            <Printer size={13} />
          </button>
          <button type="button" className={styles.toolBtn} onClick={handleCopy} title="Panoya kopyala">
            {copied ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? 'Normal görünüm' : 'Tam ekran yazım'}
          >
            {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      <div className={styles.metaHeader}>
        <div className={styles.titleRow}>
          <input
            type="text"
            className={styles.titleInput}
            placeholder="Not başlığı..."
            value={activeNote.title}
            onChange={(e) => updateActiveNote({ title: e.target.value })}
          />
          <span className={styles.saveStatus}>{activeNote.dateStr}</span>
        </div>

        <div className={styles.linksAndTagsRow}>
          <ModernSelect
            size="sm"
            ariaLabel="Notu projeye bağla"
            value={activeNote.project_id || ''}
            onChange={(val) => updateActiveNote({ project_id: val || null })}
            options={[
              { value: '', label: 'Proje: Bağlı değil' },
              ...projects.map((p) => ({ value: p.id, label: `Proje: ${p.name}` })),
            ]}
          />

          <ModernSelect
            size="sm"
            ariaLabel="Notu müşteriye bağla"
            value={activeNote.client_id || ''}
            onChange={(val) => updateActiveNote({ client_id: val || null })}
            options={[
              { value: '', label: 'Müşteri: Bağlı değil' },
              ...clients.map((c) => ({ value: c.id, label: `Müşteri: ${c.name}` })),
            ]}
          />

          {(activeNote.tags || []).map((tag) => (
            <span key={tag} className={styles.tagChip}>
              #{tag}
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                aria-label={`${tag} etiketini kaldır`}
                style={{ cursor: 'pointer', display: 'inline-flex' }}
              >
                <X size={11} />
              </button>
            </span>
          ))}

          <form className={styles.tagInputForm} onSubmit={handleAddTag}>
            <input
              type="text"
              className={styles.tagInput}
              placeholder="+ etiket ekle"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
            />
          </form>
        </div>
      </div>

      <div className={styles.editorArea}>
        {isPreview ? (
          <div
            className={styles.markdownPreview}
            onClick={handlePreviewClick}
            dangerouslySetInnerHTML={{ __html: renderedPreviewHtml }}
          />
        ) : (
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            placeholder="Düşüncelerini yaz... Blok komutları için '/' kullanabilirsin."
            value={activeNote.content}
            onChange={(e) => handleContentChange(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        )}

        {slashQuery !== null && matchingSlashCommands.length > 0 && !isPreview && (
          <div className={styles.slashPopover}>
            {matchingSlashCommands.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                className={`${styles.slashItem} ${idx === slashIndex ? styles.slashItemActive : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeSlashCommand(cmd);
                }}
              >
                <span>{cmd.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', opacity: 0.7 }}>{cmd.command}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.statusBar}>
        <span>{wordCount} kelime · {charCount} karakter</span>
        <span>GFM Markdown aktif</span>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className={styles.container}>
        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <div className={styles.sidebarTopRow}>
              <span className={styles.sidebarTitle}>
                <FileText size={14} color="var(--accent)" />
                <span>Notlar ({notes.length})</span>
              </span>

              <div className={styles.headerBtnRow}>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button type="button" className={styles.tplBtn} title="Şablondan yeni not">
                      <FilePlus2 size={13} />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      style={{
                        backgroundColor: 'var(--surface-elevated)',
                        border: '1px solid var(--border-focus)',
                        borderRadius: 'var(--radius-md)',
                        padding: '5px',
                        boxShadow: 'var(--shadow-popover)',
                        zIndex: 1000,
                        minWidth: '175px',
                      }}
                      sideOffset={5}
                    >
                      {NOTE_TEMPLATES.map((tpl) => (
                        <DropdownMenu.Item
                          key={tpl.id}
                          style={{
                            padding: '7px 10px',
                            fontSize: '12px',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            color: 'var(--text-primary)',
                          }}
                          onSelect={() => handleCreateNote(tpl)}
                        >
                          {tpl.label}
                        </DropdownMenu.Item>
                      ))}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>

                <button type="button" className={styles.newNoteBtn} onClick={() => handleCreateNote()}>
                  <Plus size={12} />
                  <span>Yeni</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              className={styles.searchInput}
              placeholder="Not veya #etiket ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.notesList}>
            {sortedAndFilteredNotes.map((n) => {
              const isSelected = n.id === activeNote?.id;
              const previewText =
                n.content.replace(/^#+.*$/m, '').trim().slice(0, 50) || 'Boş not...';
              return (
                <div
                  key={n.id}
                  className={`${styles.noteItem} ${isSelected ? styles.noteItemActive : ''}`}
                  onClick={() => setActiveNoteId(n.id)}
                >
                  <div className={styles.noteItemContent}>
                    <div className={styles.noteItemTitleRow}>
                      {n.pinned && <Pin size={11} color="var(--accent)" />}
                      <span className={styles.noteItemTitle}>{n.title || 'Başlıksız Not'}</span>
                    </div>
                    <span className={styles.noteItemPreview}>{previewText}</span>
                    <span className={styles.noteItemDate}>
                      {n.dateStr}
                      {n.tags && n.tags.length > 0 ? ` · #${n.tags[0]}` : ''}
                    </span>
                  </div>

                  <div className={styles.noteItemActions}>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      onClick={(e) => handleTogglePin(n.id, e)}
                      title={n.pinned ? 'Sabitlemeyi kaldır' : 'Başa sabitle'}
                    >
                      {n.pinned ? <PinOff size={12} /> : <Pin size={12} />}
                    </button>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      onClick={(e) => handleDeleteNote(n.id, e)}
                      title="Notu sil"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {!isExpanded && editorPane}
      </div>

      {isExpanded &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={styles.expandedSheetOverlay}>
            <div className={styles.expandedBody}>{editorPane}</div>
          </div>,
          document.body
        )}

      <Modal
        isOpen={isConvertOpen}
        onClose={() => setIsConvertOpen(false)}
        title="Satırlardan Görev Oluştur"
        subtitle="Bugünün görev listesine aktarmak istediğiniz satırları seçin."
        size="md"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setIsConvertOpen(false)}>
              Vazgeç
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!candidateLines.some((c) => c.selected)}
              onClick={handleConfirmConvert}
            >
              Görevlere Ekle ({candidateLines.filter((c) => c.selected).length})
            </Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
          {candidateLines.map((line, idx) => (
            <label key={idx} className={styles.convertItem}>
              <input
                type="checkbox"
                checked={line.selected}
                onChange={() =>
                  setCandidateLines((prev) =>
                    prev.map((c, i) => (i === idx ? { ...c, selected: !c.selected } : c))
                  )
                }
              />
              <span>{line.text}</span>
            </label>
          ))}
        </div>
      </Modal>

      {settings.ai_settings?.enabled && (
        <AiAssistantDrawer
          isOpen={isAiDrawerOpen}
          onClose={() => setIsAiDrawerOpen(false)}
          mode="extract-note"
          sourceText={activeNote.content}
        />
      )}
    </>
  );
};
