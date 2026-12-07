import React, { useState, useRef, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { RecurrenceFrequency } from '../../types/recurrence';
import { TaskPriority } from '../../types/task';
import { ModernTimePicker } from '../ui/ModernTimePicker';
import { ModernSelect } from '../ui/ModernSelect';
import { DetailedRecurrenceConfig, ModernRepeatSelect } from '../ui/ModernRepeatSelect';
import { ModernIconPicker } from '../ui/ModernIconPicker';
import { ModernPrioritySelect } from '../ui/ModernPrioritySelect';
import { ModernProjectSelect } from '../ui/ModernProjectSelect';
import { notifyMascot } from '../../services/mascotBridge';
import styles from './TaskInput.module.css';

interface TaskInputProps {
  onAddTask: (
    title: string,
    reminderAt?: string | null,
    recurrenceFrequency?: RecurrenceFrequency | null,
    icon?: string | null,
    priority?: TaskPriority | null,
    projectId?: string | null,
    extras?: {
      estimated_minutes?: number | null;
      remind_before_minutes?: number | null;
      recurrence_interval?: number;
      recurrence_weekdays?: number[];
      recurrence_month_day?: number | null;
      recurrence_end_date?: string | null;
    }
  ) => Promise<void>;
  isReadOnly: boolean;
}

export const TaskInput: React.FC<TaskInputProps> = ({ onAddTask, isReadOnly }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [remindBefore, setRemindBefore] = useState<number>(0);
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency | ''>('');
  const [recurrenceDetail, setRecurrenceDetail] = useState<DetailedRecurrenceConfig>({ frequency: '' });
  const [icon, setIcon] = useState('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
      void notifyMascot('task_creating');
    }
  }, [isOpen]);

  // Global Ctrl+N kısayolu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        if (!isReadOnly) {
          e.preventDefault();
          setIsOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReadOnly]);

  if (isReadOnly) {
    return null;
  }

  const handleClose = () => {
    setTitle('');
    setReminderTime('');
    setRemindBefore(0);
    setEstimatedMinutes(null);
    setRecurrence('');
    setRecurrenceDetail({ frequency: '' });
    setIcon('');
    setPriority('');
    setProjectId(null);
    setIsOpen(false);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await onAddTask(
        trimmed,
        reminderTime || null,
        recurrence || null,
        icon || null,
        priority || null,
        projectId || null,
        {
          estimated_minutes: estimatedMinutes,
          remind_before_minutes: reminderTime ? remindBefore : 0,
          recurrence_interval: recurrenceDetail.interval,
          recurrence_weekdays: recurrenceDetail.weekdays,
          recurrence_month_day: recurrenceDetail.month_day,
          recurrence_end_date: recurrenceDetail.end_date,
        }
      );
      setTitle('');
      setReminderTime('');
      setRemindBefore(0);
      setEstimatedMinutes(null);
      setRecurrence('');
      setRecurrenceDetail({ frequency: '' });
      setIcon('');
      setPriority('');
      setProjectId(null);
      // Bir sonraki görev için girişi hazır tut
      inputRef.current?.focus();
    } catch {
      // Hata TaskProvider feedback üzerinden gösterilir
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSubmit();
    } else if (e.key === 'Escape') {
      handleClose();
    }
  };

  if (!isOpen) {
    return (
      <div className={styles.container}>
        <button
          type="button"
          className={styles.triggerButton}
          onClick={() => setIsOpen(true)}
          aria-label="Görev ekle"
        >
          <div className={styles.triggerLeft}>
            <Plus size={16} strokeWidth={2} className={styles.triggerIcon} />
            <span>Yeni bir görev ekle...</span>
          </div>
          <span className={styles.shortcutBadge}>Ctrl + N</span>
        </button>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.inputCard}>
        <div className={styles.inputMainRow}>
          <div className={styles.dummyCheckbox} />
          <input
            ref={inputRef}
            type="text"
            className={styles.textInput}
            placeholder="Bugün neyi tamamlamak istersin?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
          />
        </div>

        <div className={styles.actionBar}>
          <div className={styles.optionsGroup}>
            <ModernIconPicker value={icon} onChange={setIcon} />

            <ModernPrioritySelect value={priority} onChange={setPriority} />

            <ModernTimePicker
              value={reminderTime}
              onChange={setReminderTime}
            />

            {reminderTime && (
              <ModernSelect
                size="sm"
                ariaLabel="Hatırlatma ön süresi"
                value={String(remindBefore)}
                onChange={(val) => setRemindBefore(Number(val))}
                options={[
                  { value: '0', label: 'Tam vaktinde' },
                  { value: '5', label: '5 dk önce' },
                  { value: '15', label: '15 dk önce' },
                  { value: '30', label: '30 dk önce' },
                ]}
              />
            )}

            <ModernSelect
              size="sm"
              ariaLabel="Tahmini süre"
              value={estimatedMinutes ? String(estimatedMinutes) : ''}
              onChange={(val) => setEstimatedMinutes(val ? Number(val) : null)}
              options={[
                { value: '', label: 'Süre: Opsiyonel' },
                { value: '15', label: '15 dk' },
                { value: '30', label: '30 dk' },
                { value: '45', label: '45 dk' },
                { value: '60', label: '60 dk' },
                { value: '90', label: '90 dk' },
                { value: '120', label: '120 dk' },
              ]}
            />

            <ModernRepeatSelect
              value={recurrence}
              onChange={setRecurrence}
              detailedValue={recurrenceDetail}
              onChangeDetailed={setRecurrenceDetail}
            />

            <ModernProjectSelect
              value={projectId}
              onChange={setProjectId}
            />
          </div>

          <div className={styles.buttonsGroup}>
            <button
              type="button"
              className={styles.cancelButton}
              onClick={handleClose}
            >
              Vazgeç
            </button>
            <button
              type="button"
              className={styles.submitButton}
              onClick={() => handleSubmit()}
              disabled={!title.trim() || isSubmitting}
            >
              Ekle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
