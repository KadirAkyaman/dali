import React, { useState, useRef, useEffect } from 'react';
import {
  Check,
  Trash2,
  Edit2,
  Clock,
  GripVertical,
  RotateCw,
  CalendarArrowDown,
  CalendarDays,
  ChevronUp,
  ChevronDown,
  Timer,
  ListTree,
  AlarmClock,
} from 'lucide-react';
import { Task, TaskPriority, Subtask } from '../../types/task';
import { RecurrenceFrequency } from '../../types/recurrence';
import { ModernTimePicker } from '../ui/ModernTimePicker';
import { ModernSelect } from '../ui/ModernSelect';
import { ModernRepeatSelect } from '../ui/ModernRepeatSelect';
import { ModernIconPicker } from '../ui/ModernIconPicker';
import { ModernPrioritySelect } from '../ui/ModernPrioritySelect';
import { SubtaskList } from './SubtaskList';
import { DynamicIcon } from '../ui/DynamicIcon';
import { ModernProjectSelect } from '../ui/ModernProjectSelect';
import { LocalRecurrenceRepository } from '../../repositories/localRepository';
import { useTasks } from '../../app/providers/TaskProvider';
import styles from './TaskItem.module.css';

const recurrenceRepo = new LocalRecurrenceRepository();

interface TaskItemProps {
  task: Task;
  index?: number;
  totalTasks?: number;
  isReadOnly: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onToggle: (id: string) => void;
  onUpdate: (
    id: string,
    updates: {
      title?: string;
      notes?: string | null;
      reminder_at?: string | null;
      remind_before_minutes?: number | null;
      estimated_minutes?: number | null;
      recurrence_frequency?: RecurrenceFrequency | null;
      icon?: string | null;
      priority?: TaskPriority | null;
      project_id?: string | null;
      subtasks?: Subtask[];
    }
  ) => void;
  onDelete: (id: string) => void;
  onSnooze?: (id: string) => void;
  onMoveToDate?: (id: string, targetDate: string | null) => Promise<void> | void;
  todayStr?: string;
  onSnoozeReminder?: (id: string) => void;
  onStartFocus?: (task: Task) => void;
  onMoveUp?: (index: number) => void;
  onMoveDown?: (index: number) => void;
  onPointerDragStart?: (index: number, clientY: number) => void;
  onDragStart?: (index: number) => void;
  onDragOver?: (index: number) => void;
  onDrop?: (index: number) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
  isDragOver?: boolean;
}

export const TaskItem: React.FC<TaskItemProps> = ({
  task,
  index = 0,
  totalTasks = 1,
  isReadOnly,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onToggle,
  onUpdate,
  onDelete,
  onSnooze,
  onMoveToDate,
  todayStr,
  onSnoozeReminder,
  onStartFocus,
  onMoveUp,
  onMoveDown,
  onPointerDragStart,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  isDragging,
  isDragOver,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showSubtasks, setShowSubtasks] = useState(() => (task.subtasks?.length ?? 0) > 0);
  const [isMovePickerOpen, setIsMovePickerOpen] = useState(false);
  const [moveDateDraft, setMoveDateDraft] = useState<string>(
    () => task.scheduled_date || todayStr || new Date().toISOString().slice(0, 10)
  );
  const prevSubtasksLenRef = useRef(task.subtasks?.length ?? 0);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNotes, setEditNotes] = useState(task.notes || '');
  const [editTime, setEditTime] = useState(task.reminder_at || '');
  const [editRemindBefore, setEditRemindBefore] = useState<number>(task.remind_before_minutes || 0);
  const [editEstimated, setEditEstimated] = useState<number | null>(task.estimated_minutes ?? null);
  const [editRepeat, setEditRepeat] = useState<RecurrenceFrequency | ''>('');
  const [editIcon, setEditIcon] = useState(task.icon || '');
  const [editPriority, setEditPriority] = useState<TaskPriority | ''>(task.priority || '');
  const [editProjectId, setEditProjectId] = useState<string | null>(task.project_id || null);
  const [showSparkles, setShowSparkles] = useState(false);
  const sparklesTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const len = task.subtasks?.length ?? 0;
    if (prevSubtasksLenRef.current === 0 && len > 0) {
      setShowSubtasks(true);
    }
    prevSubtasksLenRef.current = len;
  }, [task.subtasks?.length]);

  useEffect(() => {
    return () => {
      if (sparklesTimeoutRef.current) {
        clearTimeout(sparklesTimeoutRef.current);
      }
    };
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      setEditTitle(task.title);
      setEditNotes(task.notes || '');
      setEditTime(task.reminder_at || '');
      setEditRemindBefore(task.remind_before_minutes || 0);
      setEditEstimated(task.estimated_minutes ?? null);
      setEditIcon(task.icon || '');
      setEditPriority(task.priority || '');
      setEditProjectId(task.project_id || null);
      if (task.recurrence_rule_id) {
        recurrenceRepo.findById(task.recurrence_rule_id).then((rule) => {
          if (rule) {
            setEditRepeat(rule.frequency);
          }
        });
      } else {
        setEditRepeat('');
      }
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isEditing, task]);

  const handleToggle = () => {
    if (isReadOnly) return;
    if (task.status === 'open') {
      setShowSparkles(true);
      if (sparklesTimeoutRef.current) clearTimeout(sparklesTimeoutRef.current);
      sparklesTimeoutRef.current = setTimeout(() => setShowSparkles(false), 500);
    }
    onToggle(task.id);
  };

  const handleSave = () => {
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle) {
      onUpdate(task.id, {
        title: trimmedTitle,
        notes: editNotes.trim() ? editNotes.trim() : null,
        reminder_at: editTime || null,
        remind_before_minutes: editTime ? editRemindBefore : 0,
        estimated_minutes: editEstimated,
        recurrence_frequency: editRepeat ? (editRepeat as RecurrenceFrequency) : null,
        icon: editIcon || null,
        priority: editPriority || null,
        project_id: editProjectId || null,
      });
    } else {
      setEditTitle(task.title);
      setEditNotes(task.notes || '');
      setEditTime(task.reminder_at || '');
      setEditIcon(task.icon || '');
      setEditPriority(task.priority || '');
      setEditProjectId(task.project_id || null);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
    setEditTime(task.reminder_at || '');
    setEditIcon(task.icon || '');
    setEditPriority(task.priority || '');
    setEditProjectId(task.project_id || null);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  const { projectsById, settings } = useTasks();
  const subtasks = task.subtasks || [];
  const completedSubtasksCount = subtasks.filter((s) => s.completed).length;
  const project = task.project_id ? projectsById[task.project_id] || null : null;

  const formatTimeLabel = (hhmm: string) => {
    if (settings.time_format !== '12h') return hhmm;
    const [hStr, mStr] = hhmm.split(':');
    const h = parseInt(hStr, 10);
    if (Number.isNaN(h)) return hhmm;
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mStr || '00'} ${period}`;
  };

  const getPriorityDotClass = (p?: TaskPriority | null) => {
    if (p === 'low') return styles.priorityLow;
    if (p === 'medium') return styles.priorityMedium;
    if (p === 'high') return styles.priorityHigh;
    return '';
  };

  return (
    <div
      data-task-row-index={index}
      style={{ display: 'flex', flexDirection: 'column', width: '100%' }}
      className={isDragging ? styles.dragging : ''}
    >
      <div
        className={`${styles.taskItem} ${isDragOver ? styles.dragOver : ''}`}
        onPointerDown={(e) => {
          if (isReadOnly || isEditing || e.button !== 0 || !onPointerDragStart) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, input, textarea, select, a, label, [role="button"]')) {
            return;
          }
          onPointerDragStart(index, e.clientY);
        }}
        draggable={false}
        onDragStart={(e) => {
          e.preventDefault();
          onDragStart && onDragStart(index);
        }}
        onDragEnd={() => {
          onDragEnd && onDragEnd();
        }}
        onDragEnter={(e) => {
          if (!isReadOnly) {
            e.preventDefault();
          }
        }}
        onDragOver={(e) => {
          if (!isReadOnly) {
            e.preventDefault();
            onDragOver && onDragOver(index);
          }
        }}
        onDrop={(e) => {
          if (!isReadOnly) {
            e.preventDefault();
            onDrop && onDrop(index);
          }
        }}
      >
        {!isReadOnly && !isEditing && (
          <div className={styles.dragControls}>
            <div
              className={styles.dragHandle}
              onPointerDown={(e) => {
                if (e.button !== 0 || !onPointerDragStart) return;
                e.stopPropagation();
                onPointerDragStart(index, e.clientY);
              }}
              title="Sıralamak için basılı tutup sürükleyin"
            >
              <GripVertical size={13} style={{ pointerEvents: 'none' }} />
            </div>
            {onMoveUp && index > 0 && (
              <button
                type="button"
                className={styles.reorderBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveUp(index);
                }}
                title="Yukarı taşı"
              >
                <ChevronUp size={11} />
              </button>
            )}
            {onMoveDown && index < totalTasks - 1 && (
              <button
                type="button"
                className={styles.reorderBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveDown(index);
                }}
                title="Aşağı taşı"
              >
                <ChevronDown size={11} />
              </button>
            )}
          </div>
        )}

        {selectionMode && !isReadOnly && !isEditing && onToggleSelect && (
          <button
            type="button"
            className={`${styles.selectBox} ${isSelected ? styles.selectBoxChecked : ''}`}
            onClick={() => onToggleSelect(task.id)}
            aria-label="Görevi toplu işlem için seç"
            aria-pressed={isSelected}
          >
            {isSelected && <Check size={11} />}
          </button>
        )}

        {!isEditing && (
          <div className={styles.checkboxContainer}>
            {showSparkles && (
              <div className={styles.sparkles}>
                <span className={styles.sparkle} />
                <span className={styles.sparkle} />
                <span className={styles.sparkle} />
                <span className={styles.sparkle} />
                <span className={styles.sparkle} />
                <span className={styles.sparkle} />
              </div>
            )}

            <button
              type="button"
              className={`${styles.checkbox} ${task.status === 'completed' ? styles.checkboxCompleted : ''} ${
                isReadOnly ? styles.checkboxDisabled : ''
              }`}
              onClick={handleToggle}
              disabled={isReadOnly}
              aria-label={task.status === 'completed' ? 'Görevi tamamlanmadı olarak işaretle' : 'Görevi tamamla'}
            >
              {task.status === 'completed' && (
                <Check size={12} strokeWidth={2.6} className={styles.checkIcon} />
              )}
            </button>
          </div>
        )}

        <div className={styles.contentWrapper}>
          {isEditing ? (
            <div className={styles.editContainer}>
              <input
                ref={inputRef}
                type="text"
                className={styles.editInput}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Görev adı..."
              />
              <input
                type="text"
                className={styles.editNotesInput}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Not ekle (opsiyonel)..."
              />
              <div className={styles.editControlsRow}>
                <div className={styles.editToolsGroup}>
                  <ModernIconPicker value={editIcon} onChange={setEditIcon} />
                  <ModernPrioritySelect value={editPriority} onChange={setEditPriority} />
                  <ModernTimePicker value={editTime} onChange={setEditTime} />
                  {editTime && (
                    <ModernSelect
                      size="sm"
                      ariaLabel="Erken hatırlatma"
                      value={String(editRemindBefore)}
                      onChange={(val) => setEditRemindBefore(Number(val))}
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
                    value={editEstimated ? String(editEstimated) : ''}
                    onChange={(val) => setEditEstimated(val ? Number(val) : null)}
                    options={[
                      { value: '', label: 'Süre yok' },
                      { value: '15', label: '15 dk' },
                      { value: '30', label: '30 dk' },
                      { value: '45', label: '45 dk' },
                      { value: '60', label: '60 dk' },
                      { value: '90', label: '90 dk' },
                      { value: '120', label: '120 dk' },
                    ]}
                  />
                  <ModernRepeatSelect value={editRepeat} onChange={setEditRepeat} />
                  <ModernProjectSelect value={editProjectId} onChange={setEditProjectId} />
                </div>
                <div className={styles.editActionsGroup}>
                  <button
                    type="button"
                    className={styles.editCancelBtn}
                    onClick={handleCancel}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    className={styles.editSaveBtn}
                    onClick={handleSave}
                  >
                    Kaydet
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div className={styles.titleRow}>
                {task.priority && (
                  <span
                    className={`${styles.priorityDot} ${getPriorityDotClass(task.priority)}`}
                    title={`Öncelik: ${task.priority}`}
                  />
                )}

                {task.icon && (
                  <span className={styles.taskIconBadge} title="Kategori">
                    <DynamicIcon name={task.icon} size={12} />
                  </span>
                )}

                {project && (
                  <span
                    className={styles.projectBadge}
                    title={`Proje: ${project.name} (${project.area})`}
                  >
                    <span className={styles.projectBadgeDot} style={{ backgroundColor: project.color }} />
                    <span>{project.name}</span>
                  </span>
                )}

                <span
                  className={`${styles.title} ${task.status === 'completed' ? styles.titleCompleted : ''}`}
                  onDoubleClick={() => !isReadOnly && setIsEditing(true)}
                >
                  {task.title}
                </span>

                <div className={styles.metaGroup}>
                  {subtasks.length > 0 && (
                    <button
                      type="button"
                      className={styles.subtaskBadge}
                      onClick={() => setShowSubtasks(!showSubtasks)}
                      title="Alt görevleri göster/gizle"
                    >
                      <ListTree size={10} />
                      <span>{completedSubtasksCount}/{subtasks.length}</span>
                    </button>
                  )}

                  {task.reminder_at && (
                    <span
                      className={styles.timeBadge}
                      title={
                        task.remind_before_minutes
                          ? `Hatırlatma: ${task.remind_before_minutes} dk önce`
                          : 'Hatırlatıcı saati'
                      }
                    >
                      <Clock size={11} strokeWidth={1.8} />
                      <span>
                        {formatTimeLabel(task.reminder_at)}
                        {task.remind_before_minutes ? ` -${task.remind_before_minutes}d` : ''}
                      </span>
                    </span>
                  )}

                  {task.estimated_minutes && (
                    <span className={styles.timeBadge} title="Tahmini süre">
                      <span>{task.estimated_minutes} dk</span>
                    </span>
                  )}

                  {task.recurrence_rule_id && (
                    <span className={styles.recurrenceBadge} title="Tekrarlanan görev" aria-label="Tekrarlanan görev">
                      <RotateCw size={11} strokeWidth={1.8} />
                    </span>
                  )}

                  {task.rollover_count > 0 && (
                    <span
                      className={styles.rolloverBadge}
                      title={
                        task.rollover_count === 1
                          ? 'Dünden aktarıldı'
                          : `${task.rollover_count} gündür devrediyor`
                      }
                    >
                      · {task.rollover_count}g
                    </span>
                  )}
                </div>
              </div>

              {task.notes && (
                <span
                  className={styles.notesRow}
                  onDoubleClick={() => !isReadOnly && setIsEditing(true)}
                >
                  {task.notes}
                </span>
              )}
            </div>
          )}
        </div>

        {!isReadOnly && !isEditing && (
          <div className={styles.actions}>
            {onStartFocus && task.status === 'open' && (
              <button
                type="button"
                className={`${styles.actionButton} ${styles.actionButtonFocus}`}
                onClick={() => onStartFocus(task)}
                aria-label="Odak sayacını başlat"
                title="Odaklan (Pomodoro)"
              >
                <Timer size={13} />
              </button>
            )}

            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setShowSubtasks(!showSubtasks)}
              aria-label="Alt görev ekle/göster"
              title="Alt Görevler"
            >
              <ListTree size={13} />
            </button>

            {onSnoozeReminder && task.status === 'open' && task.reminder_at && (
              <button
                type="button"
                className={`${styles.actionButton} ${styles.actionButtonSnooze}`}
                onClick={() => onSnoozeReminder(task.id)}
                aria-label="Hatırlatıcıyı 15 dk ertele"
                title="Hatırlatıcıyı 15 dk ertele"
              >
                <AlarmClock size={13} />
              </button>
            )}

            {onSnooze && task.status === 'open' && (
              <button
                type="button"
                className={`${styles.actionButton} ${styles.actionButtonSnooze}`}
                onClick={() => onSnooze(task.id)}
                aria-label="Yarına ertele"
                title="Yarına ertele"
              >
                <CalendarArrowDown size={13} />
              </button>
            )}

            {onMoveToDate && task.status === 'open' && (
              <button
                type="button"
                className={`${styles.actionButton} ${styles.actionButtonSnooze}`}
                onClick={() => {
                  setMoveDateDraft(task.scheduled_date || todayStr || new Date().toISOString().slice(0, 10));
                  setIsMovePickerOpen((prev) => !prev);
                }}
                aria-label="Başka tarihe taşı"
                title="Başka tarihe taşı"
              >
                <CalendarDays size={13} />
              </button>
            )}

            <button
              type="button"
              className={styles.actionButton}
              onClick={() => setIsEditing(true)}
              aria-label="Görevi düzenle"
              title="Düzenle"
            >
              <Edit2 size={13} />
            </button>
            <button
              type="button"
              className={`${styles.actionButton} ${styles.actionButtonDanger}`}
              onClick={() => onDelete(task.id)}
              aria-label="Görevi sil"
              title="Sil"
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Başka Tarihe Taşıma Çubuğu */}
      {isMovePickerOpen && !isEditing && onMoveToDate && (
        <form
          className={styles.moveDateBar}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!moveDateDraft) return;
            await onMoveToDate(task.id, moveDateDraft);
            setIsMovePickerOpen(false);
          }}
        >
          <span className={styles.moveDateLabel}>Tarihe taşı:</span>
          <input
            type="date"
            className={styles.moveDateInput}
            min={todayStr}
            value={moveDateDraft}
            onChange={(e) => setMoveDateDraft(e.target.value)}
            aria-label="Hedef tarih"
          />
          <button type="submit" className={styles.moveDateConfirmBtn} disabled={!moveDateDraft}>
            Taşı
          </button>
          <button
            type="button"
            className={styles.moveDateCancelBtn}
            onClick={() => setIsMovePickerOpen(false)}
          >
            İptal
          </button>
        </form>
      )}

      {/* Alt Görevler Bölümü */}
      {showSubtasks && !isEditing && (
        <SubtaskList
          subtasks={subtasks}
          isReadOnly={isReadOnly}
          onChange={(newSubtasks) => onUpdate(task.id, { subtasks: newSubtasks })}
          onClose={() => setShowSubtasks(false)}
        />
      )}
    </div>
  );
};
