import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  X,
  CheckSquare,
  FileText,
  CornerDownLeft,
  Inbox,
  Sun,
  CalendarArrowUp,
} from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { TaskPriority } from '../../types/task';
import { ModernIconPicker } from '../ui/ModernIconPicker';
import { ModernPrioritySelect } from '../ui/ModernPrioritySelect';
import { ModernTimePicker } from '../ui/ModernTimePicker';
import { ModernProjectSelect } from '../ui/ModernProjectSelect';
import { formatDisplayDate } from '../../domain/date/dateService';
import { persistCollection } from '../../services/storageBridge';
import { notifyMascot } from '../../services/mascotBridge';
import styles from './QuickCaptureModal.module.css';

interface QuickCaptureModalProps {
  isOpen: boolean;
  todayStr: string;
  onClose: () => void;
  standalone?: boolean;
  onAddTask: (task: {
    title: string;
    notes?: string | null;
    scheduled_date?: string | null;
    reminder_at?: string | null;
    icon?: string | null;
    priority?: TaskPriority | null;
    project_id?: string | null;
    estimated_minutes?: number | null;
  }) => Promise<void>;
}

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  isOpen,
  todayStr,
  onClose,
  standalone = false,
  onAddTask,
}) => {
  const [captureMode, setCaptureMode] = useState<'task' | 'note'>('task');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(todayStr);
  const [reminderAt, setReminderAt] = useState<string>('');
  const [icon, setIcon] = useState<string>('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setNotes('');
      setSelectedDate(todayStr);
      setReminderAt('');
      setIcon('');
      setPriority('');
      setProjectId(null);
      setIsDatePopoverOpen(false);
      setSubmitting(false);
      void notifyMascot('task_creating');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen, todayStr]);

  useEffect(() => {
    if (!isOpen) return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const isToggleKey =
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'Space' || e.key === ' ' || (e.code === 'Period' && !e.shiftKey && !e.altKey));
      if (e.key === 'Escape' || isToggleKey) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', onGlobalKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);

    try {
      if (captureMode === 'note') {
        const saved = localStorage.getItem('dali_notes_collection');
        const existing = saved ? JSON.parse(saved) : [];
        const body = notes.trim();
        const newNote = {
          id: `note-${Date.now()}`,
          title: trimmed,
          content: body ? `# ${trimmed}\n\n${body}\n` : `# ${trimmed}\n\n`,
          dateStr: selectedDate || todayStr,
          updatedAt: Date.now(),
        };
        persistCollection('dali_notes_collection', [newNote, ...existing]);
        window.dispatchEvent(new CustomEvent('dali:storage-synced'));
        onClose();
        return;
      }

      await onAddTask({
        title: trimmed,
        notes: notes.trim() || null,
        scheduled_date: selectedDate,
        reminder_at: reminderAt || null,
        icon: icon || null,
        priority: priority || null,
        project_id: projectId || null,
      });

      onClose();
    } catch (err) {
      console.error('Hızlı kayıt hatası:', err);
      setSubmitting(false);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const tomorrowStr = (() => {
    const d = new Date(`${todayStr}T12:00:00`);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  })();

  const nextMondayStr = (() => {
    const d = new Date(`${todayStr}T12:00:00`);
    const day = d.getDay();
    const diff = day === 0 ? 1 : 8 - day;
    d.setDate(d.getDate() + diff);
    return d.toISOString().split('T')[0];
  })();

  const dateLabel =
    selectedDate === null
      ? 'Bekleme Havuzu'
      : selectedDate === todayStr
      ? 'Bugün'
      : selectedDate === tomorrowStr
      ? 'Yarın'
      : formatDisplayDate(selectedDate);

  return (
    <div
      className={`${styles.backdrop} ${standalone ? styles.standaloneBackdrop : ''}`}
      onClick={onClose}
    >
      <form
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-label={captureMode === 'task' ? 'Hızlı Görev Ekle' : 'Hızlı Not Ekle'}
      >
        <header className={styles.topBar}>
          <div className={styles.modeSegmented} role="tablist" aria-label="Kayıt türü">
            <button
              type="button"
              role="tab"
              aria-selected={captureMode === 'task'}
              className={`${styles.modePill} ${captureMode === 'task' ? styles.modePillActive : ''}`}
              onClick={() => setCaptureMode('task')}
            >
              <CheckSquare size={13} />
              <span>Görev</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={captureMode === 'note'}
              className={`${styles.modePill} ${captureMode === 'note' ? styles.modePillActive : ''}`}
              onClick={() => setCaptureMode('note')}
            >
              <FileText size={13} />
              <span>Not</span>
            </button>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Kapat"
            title="Kapat (Esc)"
          >
            <X size={15} />
          </button>
        </header>

        <div className={styles.composerBody}>
          <input
            ref={inputRef}
            type="text"
            className={styles.titleInput}
            placeholder={
              captureMode === 'task'
                ? 'Ne yapacaksın? (örn. Teklif dosyasını gönder)'
                : 'Not başlığı...'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={handleTitleKeyDown}
          />

          {captureMode === 'task' ? (
            <input
              type="text"
              className={styles.notesInput}
              placeholder="Kısa not veya açıklama ekle (opsiyonel)..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
          ) : (
            <textarea
              className={styles.noteTextarea}
              rows={3}
              placeholder="Not içeriğini buraya yazabilirsin... (Ctrl+Enter ile kaydet)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
          )}
        </div>

        <div className={styles.toolbar}>
          <Popover.Root open={isDatePopoverOpen} onOpenChange={setIsDatePopoverOpen}>
            <Popover.Trigger asChild>
              <button
                type="button"
                className={`${styles.dateTrigger} ${
                  selectedDate !== todayStr ? styles.dateTriggerActive : ''
                }`}
                title="Tarih seç"
              >
                {selectedDate === null ? <Inbox size={13} /> : <Calendar size={13} />}
                <span>{dateLabel}</span>
              </button>
            </Popover.Trigger>

            <Popover.Portal>
              <Popover.Content
                className={styles.datePopoverContent}
                side="bottom"
                align="start"
                sideOffset={6}
              >
                <div className={styles.datePopoverTitle}>Tarih Seç</div>
                <div className={styles.quickDateList}>
                  <button
                    type="button"
                    className={`${styles.quickDateBtn} ${
                      selectedDate === todayStr ? styles.quickDateBtnActive : ''
                    }`}
                    onClick={() => {
                      setSelectedDate(todayStr);
                      setIsDatePopoverOpen(false);
                    }}
                  >
                    <Sun size={13} />
                    <span>Bugün</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.quickDateBtn} ${
                      selectedDate === tomorrowStr ? styles.quickDateBtnActive : ''
                    }`}
                    onClick={() => {
                      setSelectedDate(tomorrowStr);
                      setIsDatePopoverOpen(false);
                    }}
                  >
                    <CalendarArrowUp size={13} />
                    <span>Yarın</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.quickDateBtn} ${
                      selectedDate === nextMondayStr ? styles.quickDateBtnActive : ''
                    }`}
                    onClick={() => {
                      setSelectedDate(nextMondayStr);
                      setIsDatePopoverOpen(false);
                    }}
                  >
                    <Calendar size={13} />
                    <span>Gelecek Pazartesi</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.quickDateBtn} ${
                      selectedDate === null ? styles.quickDateBtnActive : ''
                    }`}
                    onClick={() => {
                      setSelectedDate(null);
                      setIsDatePopoverOpen(false);
                    }}
                  >
                    <Inbox size={13} />
                    <span>Bekleme Havuzu</span>
                  </button>
                </div>

                <div className={styles.customDateSection}>
                  <span className={styles.customDateLabel}>Özel Tarih</span>
                  <input
                    type="date"
                    min={todayStr}
                    className={styles.customDateInput}
                    value={selectedDate || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedDate(e.target.value);
                        setIsDatePopoverOpen(false);
                      }
                    }}
                  />
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          {captureMode === 'task' && (
            <>
              <ModernTimePicker value={reminderAt} onChange={setReminderAt} />
              <ModernPrioritySelect value={priority} onChange={setPriority} />
              <ModernProjectSelect value={projectId} onChange={setProjectId} />
              <ModernIconPicker value={icon} onChange={setIcon} />
            </>
          )}
        </div>

        <footer className={styles.footer}>
          <div className={styles.keyboardHints}>
            <span>
              <kbd className={styles.keyKbd}>Enter</kbd> Kaydet
            </span>
            <span>
              <kbd className={styles.keyKbd}>Esc</kbd> Kapat
            </span>
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={!title.trim() || submitting}
          >
            <span>{captureMode === 'task' ? 'Görev Ekle' : 'Notu Kaydet'}</span>
            <CornerDownLeft size={13} />
          </button>
        </footer>
      </form>
    </div>
  );
};
