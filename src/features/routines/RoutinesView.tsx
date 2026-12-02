import React, { useState, useEffect, useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  RotateCw,
  Plus,
  Trash2,
  Clock,
  Sparkles,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Edit2,
  ListChecks,
  X,
} from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { persistCollection } from '../../services/storageBridge';
import {
  buildSubtasksFromRoutine,
  DayRoutine,
  DAYS_OF_WEEK,
  DEFAULT_WEEKLY_ROUTINES,
  doesMonthlyRoutineMatchDate,
  formatMonthlyScheduleLabel,
  getNextMonthlyOccurrence,
  MONTHLY_WEEK_ORDINALS,
  MonthlyRoutineItem,
  MonthlyScheduleMode,
  MonthlyWeekOrdinal,
  RoutineSubtaskItem,
  RoutineTaskItem,
} from '../../types/routine';
import { TaskPriority } from '../../types/task';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { ModernPrioritySelect } from '../../components/ui/ModernPrioritySelect';
import { ModernIconPicker } from '../../components/ui/ModernIconPicker';
import { ModernTimePicker } from '../../components/ui/ModernTimePicker';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import styles from './RoutinesView.module.css';

interface SubtaskDraftEditorProps {
  subtasks: RoutineSubtaskItem[];
  onChange: (next: RoutineSubtaskItem[]) => void;
  draft?: string;
  onDraftChange?: (next: string) => void;
}

const SubtaskDraftEditor: React.FC<SubtaskDraftEditorProps> = ({
  subtasks,
  onChange,
  draft: controlledDraft,
  onDraftChange,
}) => {
  const [internalDraft, setInternalDraft] = useState('');
  const draft = controlledDraft !== undefined ? controlledDraft : internalDraft;
  const setDraft = onDraftChange || setInternalDraft;

  const handleAdd = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([
      ...subtasks,
      { id: `rsub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: trimmed },
    ]);
    setDraft('');
  };

  return (
    <div className={styles.subtaskEditorBox}>
      <div className={styles.subtaskEditorHeader}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <ListChecks size={12} /> Alt Görevler ({subtasks.length})
        </span>
      </div>
      <div className={styles.subtaskInputRow}>
        <input
          type="text"
          className={styles.subtaskInput}
          placeholder="Alt görev adı yazıp Ekle'ye bas..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
        />
        <button type="button" className={styles.subtaskAddBtn} onClick={handleAdd}>
          + Ekle
        </button>
      </div>
      {subtasks.length > 0 && (
        <div className={styles.subtaskDraftList}>
          {subtasks.map((st, idx) => (
            <div key={st.id} className={styles.subtaskDraftItem}>
              <span>
                {idx + 1}. {st.title}
              </span>
              <button
                type="button"
                className={styles.deleteBtn}
                onClick={() => onChange(subtasks.filter((x) => x.id !== st.id))}
                title="Alt görevi kaldır"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RoutinesView: React.FC = () => {
  const {
    todayStr,
    tasks: todayTasks,
    addTask,
    updateTask,
    setFeedback,
    recurrenceRules,
    updateRecurrenceRule,
    deleteRecurrenceRule,
  } = useTasks();
  const { confirm } = useDialog();

  const [routineTab, setRoutineTab] = useState<'weekly' | 'monthly'>('weekly');

  // Load weekly routines
  const [routines, setRoutines] = useState<DayRoutine[]>(() => {
    try {
      const saved = localStorage.getItem('dali_weekly_routines');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
      return DEFAULT_WEEKLY_ROUTINES;
    } catch {
      return DEFAULT_WEEKLY_ROUTINES;
    }
  });

  // Load monthly routines
  const [monthlyRoutines, setMonthlyRoutines] = useState<MonthlyRoutineItem[]>(() => {
    try {
      const saved = localStorage.getItem('dali_monthly_routines');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  // Weekly form state (add or edit)
  const [addingDayNumber, setAddingDayNumber] = useState<number | null>(null);
  const [editingWeeklyTaskId, setEditingWeeklyTaskId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newIcon, setNewIcon] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority | ''>('');
  const [newRepeatWeekly, setNewRepeatWeekly] = useState(true);
  const [newSubtasks, setNewSubtasks] = useState<RoutineSubtaskItem[]>([]);
  const [newSubtaskDraft, setNewSubtaskDraft] = useState('');

  // Monthly form state (add or edit)
  const [isMonthlyFormOpen, setIsMonthlyFormOpen] = useState(false);
  const [editingMonthlyId, setEditingMonthlyId] = useState<string | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mScheduleMode, setMScheduleMode] = useState<MonthlyScheduleMode>('weekday_of_month');
  const [mWeekOrdinal, setMWeekOrdinal] = useState<MonthlyWeekOrdinal>(1);
  const [mWeekday, setMWeekday] = useState<number>(6);
  const [mDayOfMonth, setMDayOfMonth] = useState<number>(() => Number(todayStr.slice(8, 10)) || 1);
  const [mLastDayOfMonth, setMLastDayOfMonth] = useState<boolean>(false);
  const [mTime, setMTime] = useState('');
  const [mIcon, setMIcon] = useState('');
  const [mPriority, setMPriority] = useState<TaskPriority | ''>('');
  const [mRepeatMonthly, setMRepeatMonthly] = useState(true);
  const [mSubtasks, setMSubtasks] = useState<RoutineSubtaskItem[]>([]);
  const [mSubtaskDraft, setMSubtaskDraft] = useState('');

  const [syncedToday, setSyncedToday] = useState(false);

  // Sync weekly to localStorage & SQLite
  useEffect(() => {
    try {
      persistCollection('dali_weekly_routines', routines);
    } catch (e) {
      console.error('Haftalık rutinler kaydedilemedi:', e);
    }
  }, [routines]);

  // Sync monthly to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('dali_monthly_routines', JSON.stringify(monthlyRoutines));
    } catch (e) {
      console.error('Aylık rutinler kaydedilemedi:', e);
    }
  }, [monthlyRoutines]);

  useEffect(() => {
    const syncHandler = () => {
      try {
        const saved = localStorage.getItem('dali_weekly_routines');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 7) setRoutines(parsed);
        }
        const mSaved = localStorage.getItem('dali_monthly_routines');
        if (mSaved) {
          const mParsed = JSON.parse(mSaved);
          if (Array.isArray(mParsed)) setMonthlyRoutines(mParsed);
        }
      } catch {}
    };
    window.addEventListener('dali:storage-synced', syncHandler);
    window.addEventListener('dali:monthly-routines-changed', syncHandler);
    return () => {
      window.removeEventListener('dali:storage-synced', syncHandler);
      window.removeEventListener('dali:monthly-routines-changed', syncHandler);
    };
  }, []);

  const currentDayOfWeek = (() => {
    const d = new Date(todayStr);
    const day = d.getDay();
    return day === 0 ? 7 : day;
  })();

  const handleOpenAddForm = (dayNum: number) => {
    setAddingDayNumber(dayNum);
    setEditingWeeklyTaskId(null);
    setNewTitle('');
    setNewTime('');
    setNewIcon('');
    setNewPriority('');
    setNewRepeatWeekly(true);
    setNewSubtasks([]);
    setNewSubtaskDraft('');
  };

  const handleOpenEditWeeklyForm = (dayNum: number, task: RoutineTaskItem) => {
    setAddingDayNumber(dayNum);
    setEditingWeeklyTaskId(task.id);
    setNewTitle(task.title);
    setNewTime(task.reminder_at || '');
    setNewIcon(task.icon || '');
    setNewPriority(task.priority || '');
    setNewRepeatWeekly(task.repeatWeekly !== false);
    setNewSubtasks(task.subtasks || []);
    setNewSubtaskDraft('');
  };

  const handleSaveRoutineTask = async (dayNum: number, e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    const flushedSubtasks = newSubtaskDraft.trim()
      ? [
          ...newSubtasks,
          { id: `rsub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: newSubtaskDraft.trim() },
        ]
      : newSubtasks;

    if (editingWeeklyTaskId) {
      const prevTask = routines
        .find((d) => d.dayNumber === dayNum)
        ?.tasks.find((t) => t.id === editingWeeklyTaskId);

      setRoutines((prev) =>
        prev.map((d) =>
          d.dayNumber === dayNum
            ? {
                ...d,
                tasks: d.tasks.map((t) =>
                  t.id === editingWeeklyTaskId
                    ? {
                        ...t,
                        title: trimmed,
                        reminder_at: newTime || null,
                        icon: newIcon || null,
                        priority: (newPriority as TaskPriority) || null,
                        repeatWeekly: newRepeatWeekly,
                        subtasks: flushedSubtasks,
                      }
                    : t
                ),
              }
            : d
        )
      );

      if (dayNum === currentDayOfWeek) {
        const matchKey = (prevTask?.title || trimmed).trim().toLowerCase();
        const existingToday = todayTasks.find(
          (t) =>
            t.title.trim().toLowerCase() === matchKey ||
            t.title.trim().toLowerCase() === trimmed.toLowerCase()
        );
        if (existingToday) {
          await updateTask(existingToday.id, {
            title: trimmed,
            reminder_at: newTime || null,
            icon: newIcon || null,
            priority: (newPriority as TaskPriority) || null,
            subtasks: buildSubtasksFromRoutine(flushedSubtasks) || [],
          });
        }
      }

      setAddingDayNumber(null);
      setEditingWeeklyTaskId(null);
      setNewSubtaskDraft('');
      return;
    }

    const newTask: RoutineTaskItem = {
      id: `rout-${Date.now()}`,
      title: trimmed,
      reminder_at: newTime || null,
      icon: newIcon || null,
      priority: (newPriority as TaskPriority) || null,
      repeatWeekly: newRepeatWeekly,
      subtasks: flushedSubtasks,
    };

    if (!newRepeatWeekly && dayNum === currentDayOfWeek) {
      await addTask({
        title: newTask.title,
        reminder_at: newTask.reminder_at || null,
        icon: newTask.icon || null,
        priority: newTask.priority || null,
        subtasks: buildSubtasksFromRoutine(newTask.subtasks),
      });
      setAddingDayNumber(null);
      return;
    }

    setRoutines((prev) =>
      prev.map((d) =>
        d.dayNumber === dayNum ? { ...d, tasks: [...d.tasks, newTask] } : d
      )
    );

    if (dayNum === currentDayOfWeek) {
      await addTask({
        title: newTask.title,
        reminder_at: newTask.reminder_at || null,
        icon: newTask.icon || null,
        priority: newTask.priority || null,
        subtasks: buildSubtasksFromRoutine(newTask.subtasks),
      });
    }

    setAddingDayNumber(null);
  };

  const handleDeleteRoutineTask = (dayNum: number, taskId: string) => {
    setRoutines((prev) =>
      prev.map((d) =>
        d.dayNumber === dayNum
          ? { ...d, tasks: d.tasks.filter((t) => t.id !== taskId) }
          : d
      )
    );
  };

  const handleOpenAddMonthly = () => {
    setIsMonthlyFormOpen(true);
    setEditingMonthlyId(null);
    setMTitle('');
    setMScheduleMode('weekday_of_month');
    setMWeekOrdinal(1);
    setMWeekday(currentDayOfWeek);
    setMDayOfMonth(Number(todayStr.slice(8, 10)) || 1);
    setMLastDayOfMonth(false);
    setMTime('');
    setMIcon('');
    setMPriority('');
    setMRepeatMonthly(true);
    setMSubtasks([]);
    setMSubtaskDraft('');
  };

  const handleOpenEditMonthly = (item: MonthlyRoutineItem) => {
    const isWeekdayMode =
      item.scheduleMode === 'weekday_of_month' ||
      (item.scheduleMode === undefined && item.weekOrdinal !== undefined && item.weekday !== undefined);
    setIsMonthlyFormOpen(true);
    setEditingMonthlyId(item.id);
    setMTitle(item.title);
    setMScheduleMode(isWeekdayMode ? 'weekday_of_month' : 'day_of_month');
    setMWeekOrdinal(item.weekOrdinal ?? 1);
    setMWeekday(item.weekday ?? currentDayOfWeek);
    setMDayOfMonth(item.dayOfMonth ?? (Number(todayStr.slice(8, 10)) || 1));
    setMLastDayOfMonth(Boolean(item.lastDayOfMonth));
    setMTime(item.reminder_at || '');
    setMIcon(item.icon || '');
    setMPriority(item.priority || '');
    setMRepeatMonthly(item.repeatMonthly !== false);
    setMSubtasks(item.subtasks || []);
    setMSubtaskDraft('');
  };

  const handleSaveMonthlyRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = mTitle.trim();
    if (!trimmed) return;

    const flushedSubtasks = mSubtaskDraft.trim()
      ? [
          ...mSubtasks,
          { id: `rsub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: mSubtaskDraft.trim() },
        ]
      : mSubtasks;

    const scheduleFields: Partial<MonthlyRoutineItem> =
      mScheduleMode === 'weekday_of_month'
        ? {
            scheduleMode: 'weekday_of_month',
            weekOrdinal: mWeekOrdinal,
            weekday: mWeekday,
            dayOfMonth: undefined,
            lastDayOfMonth: undefined,
          }
        : {
            scheduleMode: 'day_of_month',
            dayOfMonth: mDayOfMonth,
            lastDayOfMonth: mLastDayOfMonth,
            weekOrdinal: undefined,
            weekday: undefined,
          };

    if (editingMonthlyId) {
      const prevMonthly = monthlyRoutines.find((m) => m.id === editingMonthlyId);
      const updatedItem: MonthlyRoutineItem = {
        ...(prevMonthly || { id: editingMonthlyId, title: trimmed }),
        title: trimmed,
        ...scheduleFields,
        reminder_at: mTime || null,
        icon: mIcon || null,
        priority: (mPriority as TaskPriority) || null,
        repeatMonthly: mRepeatMonthly,
        subtasks: flushedSubtasks,
      };

      setMonthlyRoutines((prev) =>
        prev.map((m) => (m.id === editingMonthlyId ? updatedItem : m))
      );

      if (doesMonthlyRoutineMatchDate(updatedItem, todayStr)) {
        const matchKey = (prevMonthly?.title || trimmed).trim().toLowerCase();
        const existingToday = todayTasks.find(
          (t) =>
            t.title.trim().toLowerCase() === matchKey ||
            t.title.trim().toLowerCase() === trimmed.toLowerCase()
        );
        if (existingToday) {
          await updateTask(existingToday.id, {
            title: trimmed,
            reminder_at: mTime || null,
            icon: mIcon || null,
            priority: (mPriority as TaskPriority) || null,
            subtasks: buildSubtasksFromRoutine(flushedSubtasks) || [],
          });
        }
      }

      setIsMonthlyFormOpen(false);
      setEditingMonthlyId(null);
      setMSubtaskDraft('');
      return;
    }

    const newItem: MonthlyRoutineItem = {
      id: `mrout-${Date.now()}`,
      title: trimmed,
      ...scheduleFields,
      reminder_at: mTime || null,
      icon: mIcon || null,
      priority: (mPriority as TaskPriority) || null,
      repeatMonthly: mRepeatMonthly,
      subtasks: flushedSubtasks,
    };

    const matchesToday = doesMonthlyRoutineMatchDate(newItem, todayStr);
    if (!mRepeatMonthly && matchesToday) {
      await addTask({
        title: newItem.title,
        reminder_at: newItem.reminder_at || null,
        icon: newItem.icon || null,
        priority: newItem.priority || null,
        subtasks: buildSubtasksFromRoutine(newItem.subtasks),
      });
      setIsMonthlyFormOpen(false);
      return;
    }

    setMonthlyRoutines((prev) => [...prev, newItem]);

    if (matchesToday) {
      await addTask({
        title: newItem.title,
        reminder_at: newItem.reminder_at || null,
        icon: newItem.icon || null,
        priority: newItem.priority || null,
        subtasks: buildSubtasksFromRoutine(newItem.subtasks),
      });
    }

    setIsMonthlyFormOpen(false);
  };

  const handleDeleteMonthlyRoutine = (id: string) => {
    setMonthlyRoutines((prev) => prev.filter((m) => m.id !== id));
  };

  // Sync today's weekly & monthly routines to the daily task list
  const handleApplyTodayRoutines = async () => {
    const todayWeekly = routines.find((r) => r.dayNumber === currentDayOfWeek)?.tasks || [];
    const todayMonthly = monthlyRoutines.filter((m) => doesMonthlyRoutineMatchDate(m, todayStr));

    if (todayWeekly.length === 0 && todayMonthly.length === 0) {
      setFeedback('Bugün için kayıtlı haftalık veya aylık rutin görev bulunmuyor.');
      return;
    }

    for (const t of todayWeekly) {
      await addTask({
        title: t.title,
        reminder_at: t.reminder_at || null,
        icon: t.icon || null,
        priority: t.priority || null,
        subtasks: buildSubtasksFromRoutine(t.subtasks),
      });
    }

    for (const m of todayMonthly) {
      await addTask({
        title: m.title,
        reminder_at: m.reminder_at || null,
        icon: m.icon || null,
        priority: m.priority || null,
        subtasks: buildSubtasksFromRoutine(m.subtasks),
      });
    }

    setSyncedToday(true);
    setTimeout(() => setSyncedToday(false), 2500);
  };

  const sortedMonthlyRoutines = useMemo(() => {
    return [...monthlyRoutines].sort((a, b) => {
      const nextA = getNextMonthlyOccurrence(a, todayStr)?.daysAway ?? 999;
      const nextB = getNextMonthlyOccurrence(b, todayStr)?.daysAway ?? 999;
      if (nextA !== nextB) return nextA - nextB;
      return a.title.localeCompare(b.title, 'tr');
    });
  }, [monthlyRoutines, todayStr]);

  const draftMonthlyPreview = useMemo(() => {
    const draftItem: MonthlyRoutineItem =
      mScheduleMode === 'weekday_of_month'
        ? { id: 'draft', title: mTitle, weekOrdinal: mWeekOrdinal, weekday: mWeekday }
        : { id: 'draft', title: mTitle, dayOfMonth: mDayOfMonth, lastDayOfMonth: mLastDayOfMonth };
    return getNextMonthlyOccurrence(draftItem, todayStr);
  }, [mScheduleMode, mWeekOrdinal, mWeekday, mDayOfMonth, mLastDayOfMonth, mTitle, todayStr]);

  const totalWeeklyRoutinesCount = routines.reduce((acc, d) => acc + d.tasks.length, 0);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>
            <RotateCw size={24} color="var(--accent)" /> Tekrarlı Görevler & Rutinler
          </h1>

          <button
            type="button"
            className={styles.syncBtn}
            onClick={handleApplyTodayRoutines}
            title="Bugünün gününe ait haftalık ve aylık rutin görevleri bugünkü planlayıcıya aktar"
          >
            {syncedToday ? (
              <>
                <CheckCircle2 size={13} color="var(--success)" />
                <span>Bugüne Eklendi!</span>
              </>
            ) : (
              <>
                <Sparkles size={13} />
                <span>Bugünün Rutinlerini Yükle</span>
              </>
            )}
          </button>
        </div>

        <div className={styles.modeBar}>
          <p className={styles.subTitle}>
            Haftalık ({totalWeeklyRoutinesCount}) veya aylık ({monthlyRoutines.length}) tekrarlanmasını istediğin görevleri alt görevleriyle birlikte ayarla.
          </p>

          <SegmentedControl
            value={routineTab}
            onChange={setRoutineTab}
            options={[
              { value: 'weekly', label: `Haftalık (${totalWeeklyRoutinesCount})`, icon: <Calendar size={13} /> },
              { value: 'monthly', label: `Aylık (${monthlyRoutines.length})`, icon: <CalendarDays size={13} /> },
            ]}
          />
        </div>
      </header>

      {routineTab === 'weekly' ? (
        <div className={styles.daysGrid}>
          {DAYS_OF_WEEK.map((dayInfo) => {
            const dayData = routines.find((r) => r.dayNumber === dayInfo.dayNumber) || {
              dayNumber: dayInfo.dayNumber,
              dayName: dayInfo.dayName,
              tasks: [],
            };

            const isToday = dayInfo.dayNumber === currentDayOfWeek;
            const isAdding = addingDayNumber === dayInfo.dayNumber;

            return (
              <div
                key={dayInfo.dayNumber}
                className={`${styles.dayCard} ${isToday ? styles.dayCardToday : ''}`}
              >
                <div className={styles.dayHeader}>
                  <div className={styles.dayTitleRow}>
                    <Calendar size={14} color={isToday ? 'var(--accent)' : 'var(--text-tertiary)'} />
                    <span className={styles.dayTitle}>{dayInfo.dayName}</span>
                    {isToday && <span className={styles.todayBadge}>Bugün</span>}
                    <span className={styles.taskCountBadge}>
                      ({dayData.tasks.length} görev)
                    </span>
                  </div>

                  {!isAdding && (
                    <button
                      type="button"
                      className={styles.addTriggerBtn}
                      onClick={() => handleOpenAddForm(dayInfo.dayNumber)}
                    >
                      <Plus size={11} /> Görev Ekle
                    </button>
                  )}
                </div>

                <div className={styles.tasksList}>
                  {dayData.tasks.map((task) => (
                    <div key={task.id} style={{ display: 'flex', flexDirection: 'column' }}>
                      <div className={styles.taskRow}>
                        <div className={styles.taskLeft}>
                          {task.priority && (
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                flexShrink: 0,
                                backgroundColor:
                                  task.priority === 'high'
                                    ? '#ef4444'
                                    : task.priority === 'medium'
                                    ? '#f59e0b'
                                    : '#60a5fa',
                              }}
                            />
                          )}
                          {task.icon && <DynamicIcon name={task.icon} size={13} />}
                          <span className={styles.taskTitle}>{task.title}</span>
                        </div>

                        <div className={styles.taskMeta}>
                          {task.subtasks && task.subtasks.length > 0 && (
                            <span className={styles.repeatBadge}>
                              {task.subtasks.length} alt görev
                            </span>
                          )}
                          <span className={styles.repeatBadge}>
                            {task.repeatWeekly === false ? 'Tek Seferlik' : 'Her Hafta'}
                          </span>

                          {task.reminder_at && (
                            <span className={styles.timeTag}>
                              <Clock size={10} />
                              <span>{task.reminder_at}</span>
                            </span>
                          )}

                          <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => handleOpenEditWeeklyForm(dayInfo.dayNumber, task)}
                            title="Düzenle / Alt görev ekle"
                          >
                            <Edit2 size={12} />
                          </button>

                          <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => handleDeleteRoutineTask(dayInfo.dayNumber, task.id)}
                            title="Rutin görevi sil"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      {task.subtasks && task.subtasks.length > 0 && (
                        <div className={styles.subtaskPreviewList}>
                          {task.subtasks.map((st) => (
                            <span key={st.id} className={styles.subtaskChip}>
                              • {st.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {dayData.tasks.length === 0 && !isAdding && (
                    <div className={styles.emptyState}>
                      Bu gün için ayarlanmış tekrarlı görev bulunmuyor.
                    </div>
                  )}
                </div>

                {isAdding && (
                  <form
                    onSubmit={(e) => handleSaveRoutineTask(dayInfo.dayNumber, e)}
                    className={styles.addForm}
                  >
                    <input
                      type="text"
                      autoFocus
                      className={styles.addInput}
                      placeholder={`Her ${dayInfo.dayName} günü için görev adı...`}
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                    />

                    <div className={styles.repeatOptionRow}>
                      <label className={styles.repeatOptionLabel}>
                        <input
                          type="checkbox"
                          checked={newRepeatWeekly}
                          onChange={(e) => setNewRepeatWeekly(e.target.checked)}
                          className={styles.repeatCheckbox}
                        />
                        <span>Her Hafta Tekrarla (Kalıcı Şablon)</span>
                      </label>
                      <span className={styles.repeatOptionHint}>
                        {newRepeatWeekly
                          ? 'Her hafta bu gün eklenir ve şablonda kalır.'
                          : 'Günü gelince aktarılır ve buradan silinir.'}
                      </span>
                    </div>

                    <SubtaskDraftEditor
                      subtasks={newSubtasks}
                      onChange={setNewSubtasks}
                      draft={newSubtaskDraft}
                      onDraftChange={setNewSubtaskDraft}
                    />

                    <div className={styles.addControlsRow}>
                      <div className={styles.toolsGroup}>
                        <ModernTimePicker value={newTime} onChange={setNewTime} />
                        <ModernPrioritySelect value={newPriority} onChange={setNewPriority} />
                        <ModernIconPicker value={newIcon} onChange={setNewIcon} />
                      </div>

                      <div className={styles.formActions}>
                        <button
                          type="button"
                          className={styles.cancelBtn}
                          onClick={() => {
                            setAddingDayNumber(null);
                            setEditingWeeklyTaskId(null);
                          }}
                        >
                          Vazgeç
                        </button>
                        <button
                          type="submit"
                          disabled={!newTitle.trim()}
                          className={styles.submitBtn}
                        >
                          {editingWeeklyTaskId ? 'Güncelle' : 'Ekle'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={styles.daysGrid}>
          <div className={styles.dayCard}>
            <div className={styles.dayHeader}>
              <div className={styles.dayTitleRow}>
                <CalendarDays size={15} color="var(--accent)" />
                <span className={styles.dayTitle}>Aylık Tekrarlanan Görevler</span>
                <span className={styles.taskCountBadge}>({monthlyRoutines.length} görev)</span>
              </div>

              {!isMonthlyFormOpen && (
                <button
                  type="button"
                  className={styles.addTriggerBtn}
                  onClick={handleOpenAddMonthly}
                >
                  <Plus size={11} /> Aylık Görev Ekle
                </button>
              )}
            </div>

            {isMonthlyFormOpen && (
              <form onSubmit={handleSaveMonthlyRoutine} className={styles.addForm}>
                <input
                  type="text"
                  autoFocus
                  className={styles.addInput}
                  placeholder="Aylık tekrarlanacak görev adı (örn. KDV Beyannamesi, Kira Ödemesi)..."
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                />

                <div className={styles.monthlyModeSwitcher}>
                  <SegmentedControl
                    ariaLabel="Aylık tekrarlama türü"
                    value={mScheduleMode}
                    onChange={(val) => setMScheduleMode(val as MonthlyScheduleMode)}
                    options={[
                      { value: 'weekday_of_month', label: 'Hafta & Gün (İlk Cumartesi vb.)' },
                      { value: 'day_of_month', label: 'Ayın Günü (2., 8., 30., Son Gün)' },
                    ]}
                  />
                </div>

                {mScheduleMode === 'weekday_of_month' ? (
                  <div className={styles.monthlyRowMeta}>
                    <span className={styles.repeatOptionHint} style={{ fontSize: 12, fontWeight: 600 }}>
                      Her ayın
                    </span>
                    <select
                      className={styles.monthlyDaySelect}
                      value={mWeekOrdinal}
                      onChange={(e) => setMWeekOrdinal(Number(e.target.value) as MonthlyWeekOrdinal)}
                      aria-label="Hafta sırası"
                    >
                      {MONTHLY_WEEK_ORDINALS.map((ord) => (
                        <option key={ord.value} value={ord.value}>
                          {ord.label}
                        </option>
                      ))}
                    </select>

                    <select
                      className={styles.monthlyDaySelect}
                      value={mWeekday}
                      onChange={(e) => setMWeekday(Number(e.target.value))}
                      aria-label="Haftanın günü"
                    >
                      {DAYS_OF_WEEK.map((d) => (
                        <option key={d.dayNumber} value={d.dayNumber}>
                          {d.dayName}
                        </option>
                      ))}
                    </select>
                    <span className={styles.repeatOptionHint} style={{ fontSize: 12 }}>
                      günü
                    </span>
                  </div>
                ) : (
                  <div className={styles.monthlyRowMeta}>
                    <span className={styles.repeatOptionHint} style={{ fontSize: 12, fontWeight: 600 }}>
                      Her ayın
                    </span>
                    <select
                      className={styles.monthlyDaySelect}
                      disabled={mLastDayOfMonth}
                      value={mDayOfMonth}
                      onChange={(e) => setMDayOfMonth(Number(e.target.value))}
                      aria-label="Ayın günü"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                        <option key={day} value={day}>
                          {day}. günü
                        </option>
                      ))}
                    </select>

                    <label className={styles.repeatOptionLabel}>
                      <input
                        type="checkbox"
                        checked={mLastDayOfMonth}
                        onChange={(e) => setMLastDayOfMonth(e.target.checked)}
                        className={styles.repeatCheckbox}
                      />
                      <span>Ayın Son Günü</span>
                    </label>
                  </div>
                )}

                {draftMonthlyPreview && (
                  <div className={styles.nextPreviewBadge}>
                    <Calendar size={12} />
                    <span>
                      Sonraki tetikleme:{' '}
                      <strong>
                        {draftMonthlyPreview.daysAway === 0
                          ? 'Bugün'
                          : format(parseISO(draftMonthlyPreview.date), 'd MMMM yyyy EEEE', { locale: tr })}
                      </strong>
                      {draftMonthlyPreview.daysAway > 0
                        ? ` (${draftMonthlyPreview.daysAway} gün sonra)`
                        : ''}
                    </span>
                  </div>
                )}

                <div className={styles.repeatOptionRow}>
                  <label className={styles.repeatOptionLabel}>
                    <input
                      type="checkbox"
                      checked={mRepeatMonthly}
                      onChange={(e) => setMRepeatMonthly(e.target.checked)}
                      className={styles.repeatCheckbox}
                    />
                    <span>Her Ay Tekrarla (Kalıcı Şablon)</span>
                  </label>
                  <span className={styles.repeatOptionHint}>
                    {mRepeatMonthly
                      ? 'Her ay seçilen gün eklenir ve şablonda kalır.'
                      : 'Günü gelince aktarılır ve buradan silinir.'}
                  </span>
                </div>

                <SubtaskDraftEditor
                  subtasks={mSubtasks}
                  onChange={setMSubtasks}
                  draft={mSubtaskDraft}
                  onDraftChange={setMSubtaskDraft}
                />

                <div className={styles.addControlsRow}>
                  <div className={styles.toolsGroup}>
                    <ModernTimePicker value={mTime} onChange={setMTime} />
                    <ModernPrioritySelect value={mPriority} onChange={setMPriority} />
                    <ModernIconPicker value={mIcon} onChange={setMIcon} />
                  </div>

                  <div className={styles.formActions}>
                    <button
                      type="button"
                      className={styles.cancelBtn}
                      onClick={() => {
                        setIsMonthlyFormOpen(false);
                        setEditingMonthlyId(null);
                      }}
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      disabled={!mTitle.trim()}
                      className={styles.submitBtn}
                    >
                      {editingMonthlyId ? 'Güncelle' : 'Ekle'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className={styles.tasksList}>
              {sortedMonthlyRoutines.map((item) => {
                const isTodayMatch = doesMonthlyRoutineMatchDate(item, todayStr);
                const nextOcc = getNextMonthlyOccurrence(item, todayStr);
                return (
                  <div key={item.id} style={{ display: 'flex', flexDirection: 'column' }}>
                    <div className={styles.taskRow}>
                      <div className={styles.taskLeft}>
                        {item.priority && (
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              flexShrink: 0,
                              backgroundColor:
                                item.priority === 'high'
                                  ? '#ef4444'
                                  : item.priority === 'medium'
                                  ? '#f59e0b'
                                  : '#60a5fa',
                            }}
                          />
                        )}
                        {item.icon && <DynamicIcon name={item.icon} size={13} />}
                        <span className={styles.dayBadge}>
                          {formatMonthlyScheduleLabel(item)}
                        </span>
                        {isTodayMatch ? (
                          <span className={styles.todayBadge}>Bugün</span>
                        ) : (
                          nextOcc && (
                            <span className={styles.repeatBadge} title="Sonraki tetikleme">
                              {format(parseISO(nextOcc.date), 'd MMM', { locale: tr })} · {nextOcc.daysAway}g
                            </span>
                          )
                        )}
                        <span className={styles.taskTitle}>{item.title}</span>
                      </div>

                      <div className={styles.taskMeta}>
                        {item.subtasks && item.subtasks.length > 0 && (
                          <span className={styles.repeatBadge}>
                            {item.subtasks.length} alt görev
                          </span>
                        )}
                        <span className={styles.repeatBadge}>
                          {item.repeatMonthly === false ? 'Tek Seferlik' : 'Her Ay'}
                        </span>

                        {item.reminder_at && (
                          <span className={styles.timeTag}>
                            <Clock size={10} />
                            <span>{item.reminder_at}</span>
                          </span>
                        )}

                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => handleOpenEditMonthly(item)}
                          title="Düzenle / Alt görev ekle"
                        >
                          <Edit2 size={12} />
                        </button>

                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => handleDeleteMonthlyRoutine(item.id)}
                          title="Aylık rutini sil"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    {item.subtasks && item.subtasks.length > 0 && (
                      <div className={styles.subtaskPreviewList}>
                        {item.subtasks.map((st) => (
                          <span key={st.id} className={styles.subtaskChip}>
                            • {st.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sortedMonthlyRoutines.length === 0 && !isMonthlyFormOpen && (
                <div className={styles.emptyState}>
                  Henüz aylık tekrarlanan görev eklenmemiş. Sağ üstten &ldquo;Aylık Görev Ekle&rdquo; butonuna basabilirsin.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Aktif Tekrar Kuralları Yönetimi (B5) */}
      <section className={styles.rulesSection}>
        <div className={styles.rulesHeader}>
          <h2 className={styles.rulesTitle}>Otomatik Görev Tekrar Kuralları ({recurrenceRules.length})</h2>
        </div>

        {recurrenceRules.length === 0 ? (
          <div className={styles.emptyState}>
            Görev eklerken tekrar seçtiğinizde oluşan gelişmiş kurallar burada yönetilir.
          </div>
        ) : (
          recurrenceRules.map((rule) => (
            <div key={rule.id} className={styles.ruleRow}>
              <div className={styles.ruleInfo}>
                <span className={styles.ruleName}>
                  {rule.title} {!rule.is_active ? '(Duraklatıldı)' : ''}
                </span>
                <span className={styles.ruleMeta}>
                  {rule.frequency === 'daily'
                    ? `Her ${rule.interval || 1} günde bir`
                    : rule.frequency === 'weekdays'
                    ? 'Hafta içi (Pzt-Cum)'
                    : rule.frequency === 'weekly'
                    ? `Her ${rule.interval || 1} haftada bir${rule.weekdays?.length ? ` · Günler: ${rule.weekdays.join(',')}` : ''}`
                    : `Her ay ${rule.month_day || rule.start_date.slice(8)}. gün`}
                  {rule.end_date ? ` · Bitiş: ${rule.end_date}` : ''}
                </span>
              </div>

              <div className={styles.ruleActions}>
                <button
                  type="button"
                  className={styles.ruleBtn}
                  onClick={() => updateRecurrenceRule(rule.id, { is_active: !rule.is_active })}
                >
                  {rule.is_active ? 'Duraklat' : 'Devam Ettir'}
                </button>
                <button
                  type="button"
                  className={styles.ruleBtn}
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Tekrar Kuralını Sil',
                      message: `"${rule.title}" tekrar kuralı kalıcı olarak kaldırılacak.`,
                      confirmLabel: 'Sil',
                      tone: 'danger',
                    });
                    if (ok) await deleteRecurrenceRule(rule.id);
                  }}
                >
                  Sil
                </button>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
};
