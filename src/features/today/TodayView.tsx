import React, { useState, useEffect, useMemo } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  AlertTriangle,
  CheckCircle,
  Circle,
  CheckSquare,
  Inbox,
  List,
  Clock,
  CalendarDays,
  MoonStar,
  MoreHorizontal,
  Scissors,
  Sparkles,
  Timer,
  FileText,
  Copy,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { Task, TaskPriority } from '../../types/task';
import { RecurrenceFrequency } from '../../types/recurrence';
import { getProcrastinatedTasks } from '../../domain/insights/insightService';
import { Button } from '../../components/ui/Button';
import { TaskItem } from '../../components/tasks/TaskItem';
import { TaskInput } from '../../components/tasks/TaskInput';
import { TaskFilterBar } from '../../components/tasks/TaskFilterBar';
import { RoutineTemplatesModal } from '../../components/tasks/RoutineTemplatesModal';
import { FocusTimerModal } from '../../components/focus/FocusTimerModal';
import { AiAssistantDrawer } from '../../components/ai/AiAssistantDrawer';
import { TimeboxView } from './TimeboxView';
import { formatDisplayDate, isPastDate } from '../../domain/date/dateService';
import { QuoteService, Quote } from '../../domain/quote/quoteService';
import { localInstitutionContentRepository } from '../../repositories/localInstitutionContentRepository';
import { notifyMascot } from '../../services/mascotBridge';
import { localClientRepository } from '../../repositories/localClientRepository';
import { InstitutionContent } from '../../types/institutionContent';
import styles from './TodayView.module.css';

export const TodayView: React.FC<{ onOpenDailyShutdown?: () => void }> = ({
  onOpenDailyShutdown,
}) => {
  const {
    tasks,
    settings,
    selectedDate,
    setSelectedDate,
    todayStr,
    addTask,
    toggleTask,
    updateTask,
    deleteTask,
    moveTaskToDate,
    reorderTasks,
    snoozeTaskToTomorrow,
    snoozeTaskReminder,
    bulkCompleteTasks,
    bulkMoveTasksToDate,
    bulkDeleteTasks,
    setFeedback,
  } = useTasks();
  const { confirm } = useDialog();

  const [viewMode, setViewMode] = useState<'list' | 'timebox'>('list');
  const [selectionMode, setSelectionMode] = useState(false);
  const [showRadar, setShowRadar] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const tomorrowStr = useMemo(
    () => format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd'),
    [todayStr]
  );

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [quote, setQuote] = useState<Quote>(() => QuoteService.getDailyQuote(todayStr));
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [isFocusModalOpen, setIsFocusModalOpen] = useState(false);
  const [aiBreakdownTaskTitle, setAiBreakdownTaskTitle] = useState<string | null>(null);
  const [institutionContents, setInstitutionContents] = useState<InstitutionContent[]>([]);
  const [institutionNames, setInstitutionNames] = useState<Record<string, string>>({});
  const [copiedContentId, setCopiedContentId] = useState<string | null>(null);
  const [expandedInstitutionIds, setExpandedInstitutionIds] = useState<Set<string>>(() => new Set());

  const toggleInstitutionExpand = (id: string) => {
    setExpandedInstitutionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    setQuote(QuoteService.getDailyQuote(todayStr));
  }, [todayStr]);

  useEffect(() => {
    const refreshContents = () => {
      setInstitutionContents(localInstitutionContentRepository.getAll().filter((item) => item.date === selectedDate).sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || a.title.localeCompare(b.title, 'tr')));
      setInstitutionNames(Object.fromEntries(localClientRepository.getClients().map((client) => [client.id, client.name])));
    };
    refreshContents();
    window.addEventListener('dali:collection-persisted', refreshContents);
    return () => window.removeEventListener('dali:collection-persisted', refreshContents);
  }, [selectedDate]);

  const handleNextQuote = () => {
    setQuote(QuoteService.getRandomQuote());
  };

  const isCurrentToday = selectedDate === todayStr;
  const isPast = isPastDate(selectedDate, todayStr);
  const isReadOnly = isPast;

  const totalCount = tasks.length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const progressPercent = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  // Available icons in current day's tasks
  const availableIcons = Array.from(
    new Set(tasks.map((t) => t.icon).filter(Boolean))
  ) as string[];

  // Tamamlananları ayara göre alta taşı veya mevcut sırada tut
  const sortedTasks = [...tasks].sort((a, b) => {
    if (settings.move_completed_to_bottom && a.status !== b.status) {
      return a.status === 'completed' ? 1 : -1;
    }
    return a.sort_order - b.sort_order;
  });

  const displayedTasks = activeFilter
    ? sortedTasks.filter((t) => t.icon === activeFilter)
    : sortedTasks;
  const openTasks = displayedTasks.filter((task) => task.status === 'open');
  const completedTasks = displayedTasks.filter((task) => task.status === 'completed');
  const procrastinatedTasks = useMemo(
    () => (isReadOnly ? [] : getProcrastinatedTasks(tasks, 3).slice(0, 3)),
    [tasks, isReadOnly]
  );

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (index: number) => {
    if (draggedIndex === null || draggedIndex === index) return;
    setDragOverIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleMoveUp = async (index: number) => {
    const task = displayedTasks[index];
    const prevTask = displayedTasks[index - 1];
    if (!task || !prevTask) return;
    const idxA = sortedTasks.findIndex((t) => t.id === task.id);
    const idxB = sortedTasks.findIndex((t) => t.id === prevTask.id);
    if (idxA === -1 || idxB === -1) return;
    const reordered = [...sortedTasks];
    const [moved] = reordered.splice(idxA, 1);
    reordered.splice(idxB, 0, moved);
    await reorderTasks(reordered.map((t) => t.id));
  };

  const handleMoveDown = async (index: number) => {
    const task = displayedTasks[index];
    const nextTask = displayedTasks[index + 1];
    if (!task || !nextTask) return;
    const idxA = sortedTasks.findIndex((t) => t.id === task.id);
    const idxB = sortedTasks.findIndex((t) => t.id === nextTask.id);
    if (idxA === -1 || idxB === -1) return;
    const reordered = [...sortedTasks];
    const [moved] = reordered.splice(idxA, 1);
    reordered.splice(idxB, 0, moved);
    await reorderTasks(reordered.map((t) => t.id));
  };

  const reorderByDisplayIndices = async (sourceIndex: number, targetIndex: number) => {
    if (sourceIndex === targetIndex) return;
    const draggedTask = displayedTasks[sourceIndex];
    const targetTask = displayedTasks[targetIndex];
    if (!draggedTask || !targetTask) return;

    const idxA = sortedTasks.findIndex((t) => t.id === draggedTask.id);
    const idxB = sortedTasks.findIndex((t) => t.id === targetTask.id);
    if (idxA === -1 || idxB === -1) return;

    const reordered = [...sortedTasks];
    const [movedItem] = reordered.splice(idxA, 1);
    reordered.splice(idxB, 0, movedItem);
    await reorderTasks(reordered.map((t) => t.id));
  };

  const handlePointerDragStart = (sourceIndex: number, startY: number) => {
    let active = false;
    let currentTarget: number | null = null;
    const prevUserSelect = document.body.style.userSelect;

    const computeTargetFromY = (clientY: number): number | null => {
      const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-task-row-index]'));
      if (rows.length === 0) return null;
      let bestIdx = sourceIndex;
      let bestDist = Infinity;
      for (const row of rows) {
        const idxAttr = row.getAttribute('data-task-row-index');
        if (idxAttr === null) continue;
        const rowIdx = parseInt(idxAttr, 10);
        if (Number.isNaN(rowIdx)) continue;
        const rect = row.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        const dist = Math.abs(clientY - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = rowIdx;
        }
      }
      return bestIdx;
    };

    const onMove = (ev: PointerEvent) => {
      if (!active && Math.abs(ev.clientY - startY) >= 5) {
        active = true;
        document.body.style.userSelect = 'none';
        setDraggedIndex(sourceIndex);
      }
      if (!active) return;
      const nextTarget = computeTargetFromY(ev.clientY);
      currentTarget = nextTarget;
      setDragOverIndex(nextTarget !== null && nextTarget !== sourceIndex ? nextTarget : null);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      document.body.style.userSelect = prevUserSelect;
      setDraggedIndex(null);
      setDragOverIndex(null);
    };

    const onUp = () => {
      const wasActive = active;
      const target = currentTarget;
      cleanup();
      if (wasActive && target !== null && target !== sourceIndex) {
        void reorderByDisplayIndices(sourceIndex, target);
      }
    };

    const onCancel = () => {
      cleanup();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const handleDrop = async (targetIndex: number) => {
    const src = draggedIndex;
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (src === null || src === targetIndex) return;
    await reorderByDisplayIndices(src, targetIndex);
  };

  const handleApplyTemplate = async (
    templateTasks: { title: string; icon?: string; priority?: TaskPriority }[]
  ) => {
    for (const t of templateTasks) {
      await addTask({
        title: t.title,
        icon: t.icon || null,
        priority: t.priority || null,
      });
    }
  };

  const renderInstitutionTaskRow = (item: InstitutionContent) => {
    const isExpanded = expandedInstitutionIds.has(item.id);
    return (
      <article
        className={`${styles.institutionTaskRow} ${item.completed ? styles.institutionTaskDone : ''}`}
        key={item.id}
      >
        <button
          type="button"
          className={styles.institutionTaskCheck}
          onClick={(e) => {
            e.stopPropagation();
            const willComplete = !item.completed;
            localInstitutionContentRepository.toggleCompleted(item.id);
            if (willComplete) {
              void notifyMascot('task_completed');
            }
            setInstitutionContents(
              localInstitutionContentRepository
                .getAll()
                .filter((entry) => entry.date === selectedDate)
                .sort(
                  (a, b) =>
                    Number(Boolean(a.completed)) - Number(Boolean(b.completed)) ||
                    a.title.localeCompare(b.title, 'tr')
                )
            );
            setFeedback(
              item.completed
                ? 'Kurum işi yapılacaklara alındı.'
                : 'Kurum işi tamamlandı olarak işaretlendi.'
            );
          }}
          aria-label={item.completed ? 'Yapılmadı işaretle' : 'Yapıldı işaretle'}
        >
          {item.completed ? <CheckCircle size={17} /> : <Circle size={17} />}
        </button>

        <div
          className={styles.institutionTaskMain}
          onClick={() => toggleInstitutionExpand(item.id)}
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleInstitutionExpand(item.id);
            }
          }}
        >
          <div className={styles.institutionTaskHeader}>
            <div>
              <strong className={styles.institutionTaskTitle}>
                <span className={styles.institutionChevron}>
                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
                <span>{item.title}</span>
              </strong>
              <small>{institutionNames[item.institution_id] || 'Kurum'}</small>
            </div>
            <button
              type="button"
              className={styles.institutionTaskCopy}
              onClick={async (e) => {
                e.stopPropagation();
                try {
                  await navigator.clipboard.writeText(item.content);
                  setCopiedContentId(item.id);
                  setFeedback('Kurum içeriği panoya kopyalandı.');
                  window.setTimeout(() => setCopiedContentId(null), 1500);
                } catch {
                  setFeedback('Panoya kopyalanamadı.');
                }
              }}
            >
              <Copy size={13} />
              {copiedContentId === item.id ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
          {isExpanded && <p className={styles.institutionTaskContent}>{item.content}</p>}
        </div>
      </article>
    );
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <div className={styles.headingCopy}>
            <div className={styles.titleLine}>
              <h1 className={styles.title}>{formatDisplayDate(selectedDate)}</h1>
              {!isCurrentToday && (
                <button
                  type="button"
                  className={styles.returnTodayButton}
                  onClick={() => setSelectedDate(todayStr)}
                  title="Bugünün tarihine dön"
                >
                  <CalendarDays size={14} />
                  Bugüne dön
                </button>
              )}
            </div>

            <div className={styles.progressSummaryRow}>
              {totalCount > 0 ? (
                <span className={styles.progressRingWrap}>
                  <svg width="16" height="16" viewBox="0 0 20 20" className={styles.progressRingSvg} aria-hidden="true">
                    <circle
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      strokeWidth="2.2"
                      className={styles.progressRingTrack}
                    />
                    <circle
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      strokeWidth="2.2"
                      strokeDasharray={2 * Math.PI * 7.5}
                      strokeDashoffset={2 * Math.PI * 7.5 * (1 - progressPercent / 100)}
                      className={styles.progressRingBar}
                    />
                  </svg>
                  <span>
                    {completedCount} / {totalCount} görev tamamlandı · %{Math.round(progressPercent)}
                  </span>
                </span>
              ) : (
                <span className={styles.progressRingWrap}>Bugün için henüz görev yok</span>
              )}

              {procrastinatedTasks.length > 0 && (
                <button
                  type="button"
                  className={`${styles.radarTriggerPill} ${showRadar ? styles.radarTriggerPillActive : ''}`}
                  onClick={() => setShowRadar((prev) => !prev)}
                  aria-expanded={showRadar}
                  title="3+ gündür devreden görevleri incele"
                >
                  <AlertTriangle size={11} />
                  <span>{procrastinatedTasks.length} devreden</span>
                </button>
              )}
            </div>
          </div>

          <div className={styles.headerActions}>
            <div className={styles.viewModePillGroup} aria-label="Görünüm seçimi">
              <button
                type="button"
                className={`${styles.viewModeBtn} ${viewMode === 'list' ? styles.viewModeBtnActive : ''}`}
                onClick={() => setViewMode('list')}
                title="Liste görünümü"
              >
                <List size={14} />
                <span>Liste</span>
              </button>
              <button
                type="button"
                className={`${styles.viewModeBtn} ${viewMode === 'timebox' ? styles.viewModeBtnActive : ''}`}
                onClick={() => setViewMode('timebox')}
                title="Zaman çizelgesi görünümü"
              >
                <Clock size={14} />
                <span>Çizelge</span>
              </button>
            </div>

            {!isReadOnly && (
              <>
                <button
                  type="button"
                  className={`${styles.toolbarButton} ${styles.focusButton}`}
                  onClick={() => {
                    setFocusTask(null);
                    setIsFocusModalOpen(true);
                  }}
                  title="Serbest odak sayacı"
                >
                  <Timer size={14} />
                  <span>Odaklan</span>
                </button>

                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      className={styles.moreMenuBtn}
                      aria-label="Diğer gün aksiyonları"
                      title="Şablonlar, toplu seçim ve kapanış"
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content className={styles.dropdownContent} align="end" sideOffset={6}>
                      <DropdownMenu.Item
                        className={styles.dropdownItem}
                        onSelect={() => setIsTemplatesOpen(true)}
                      >
                        <Sparkles size={14} />
                        <span>Rutin Şablonları</span>
                      </DropdownMenu.Item>
                      {viewMode === 'list' && totalCount > 0 && (
                        <DropdownMenu.Item
                          className={styles.dropdownItem}
                          onSelect={() => {
                            setSelectionMode((prev) => !prev);
                            setSelectedIds([]);
                          }}
                        >
                          <CheckSquare size={14} />
                          <span>{selectionMode ? 'Toplu Seçimi Bitir' : 'Toplu Seç'}</span>
                        </DropdownMenu.Item>
                      )}
                      {isCurrentToday && onOpenDailyShutdown && (
                        <DropdownMenu.Item
                          className={styles.dropdownItem}
                          onSelect={onOpenDailyShutdown}
                        >
                          <MoonStar size={14} />
                          <span>Gün Sonu Kapanışı</span>
                        </DropdownMenu.Item>
                      )}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </>
            )}
          </div>
        </div>
      </header>

      {showRadar && procrastinatedTasks.length > 0 && (
        <section className={styles.procrastinationBanner} aria-label="Erteleme radarı">
          <div className={styles.procrastinationHeader}>
            <AlertTriangle size={14} />
            <strong>Devreden Görevler ({procrastinatedTasks.length})</strong>
            <span>3+ gündür aktarılan işleri küçük bir adıma böl veya havuza al.</span>
          </div>
          <div className={styles.procrastinationList}>
            {procrastinatedTasks.map((t) => (
              <div key={t.id} className={styles.procrastinationItem}>
                <span className={styles.procrastinationTitle}>
                  <b>{t.rollover_count}g</b> {t.title}
                </span>
                <div className={styles.procrastinationActions}>
                  <button
                    type="button"
                    className={styles.radarBtn}
                    onClick={async () => {
                      await addTask({
                        title: `${t.title} — 15 dk ilk adım`,
                        scheduled_date: todayStr,
                        estimated_minutes: 15,
                        priority: 'high',
                      });
                      await moveTaskToDate(t.id, null);
                      setFeedback('Görev 15 dakikalık başlangıç adımına bölündü.');
                    }}
                  >
                    <Scissors size={12} /> 15dk Böl
                  </button>
                  <button
                    type="button"
                    className={styles.radarBtn}
                    onClick={() => moveTaskToDate(t.id, null)}
                  >
                    <Inbox size={12} /> Havuza Al
                  </button>
                  {settings.ai_settings?.enabled && (
                    <button
                      type="button"
                      className={styles.radarBtn}
                      onClick={() => setAiBreakdownTaskTitle(t.title)}
                    >
                      <Sparkles size={12} /> Parçala
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* İkon / Kategori Filtreleme Çubuğu */}
      {viewMode === 'list' && (
        <TaskFilterBar
          availableIcons={availableIcons}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />
      )}

      {viewMode === 'timebox' ? (
        <TimeboxView
          tasks={tasks}
          isToday={isCurrentToday}
          isReadOnly={isReadOnly}
          onToggleTask={toggleTask}
          onUpdateTask={(id, updates) => updateTask(id, updates)}
          onAddTaskAtHour={(hourStr, titleText, estMinutes) =>
            addTask({
              title: titleText || 'Saatli Görev',
              reminder_at: hourStr,
              estimated_minutes: estMinutes ?? 45,
            })
          }
          onStartFocus={(t) => {
            setFocusTask(t);
            setIsFocusModalOpen(true);
          }}
        />
      ) : (
        <section
          className={styles.taskList}
          onDragEnter={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(e) => {
            e.preventDefault();
          }}
        >
          {institutionContents.some((item) => !item.completed) && <>
            <div className={styles.taskSectionHeading}><span><FileText size={14}/>Kurum işleri</span><span className={styles.sectionCount}>{institutionContents.filter((item) => !item.completed).length} / {institutionContents.length}</span></div>
            {institutionContents.filter((item) => !item.completed).map(renderInstitutionTaskRow)}
          </>}
          {openTasks.length > 0 && (
            <div className={styles.taskSectionHeading}>
              <span><span className={styles.openDot} />Yapılacaklar</span>
              <span className={styles.sectionCount}>{openTasks.length}</span>
            </div>
          )}

          {openTasks.map((task) => {
            const index = displayedTasks.indexOf(task);
            return (
              <TaskItem
                key={task.id}
                task={task}
                index={index}
                totalTasks={displayedTasks.length}
                isReadOnly={isReadOnly}
                selectionMode={selectionMode}
                isSelected={selectedIds.includes(task.id)}
                onToggleSelect={(id) =>
                  setSelectedIds((prev) =>
                    prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                  )
                }
                onToggle={toggleTask}
                onUpdate={(id, updates) => updateTask(id, updates)}
                onDelete={deleteTask}
                onSnooze={snoozeTaskToTomorrow}
                onMoveToDate={moveTaskToDate}
                todayStr={todayStr}
                onSnoozeReminder={(id) => snoozeTaskReminder(id, 15)}
                onStartFocus={(t) => {
                  setFocusTask(t);
                  setIsFocusModalOpen(true);
                }}
                onMoveUp={handleMoveUp}
                onMoveDown={handleMoveDown}
                onPointerDragStart={handlePointerDragStart}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
              />
            );
          })}

          <TaskInput
            onAddTask={(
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
            ) =>
              addTask({
                title,
                reminder_at: reminderAt,
                recurrence_frequency: recurrenceFrequency,
                icon: icon || null,
                priority: priority || null,
                project_id: projectId || null,
                estimated_minutes: extras?.estimated_minutes,
                remind_before_minutes: extras?.remind_before_minutes,
                recurrence_interval: extras?.recurrence_interval,
                recurrence_weekdays: extras?.recurrence_weekdays,
                recurrence_month_day: extras?.recurrence_month_day,
                recurrence_end_date: extras?.recurrence_end_date,
              })
            }
            isReadOnly={isReadOnly}
          />

          {totalCount === 0 && (
            <div className={styles.emptyState}>
              <span className={styles.emptyIcon}><CheckCircle size={19} /></span>
              <span className={styles.emptyTitle}>{isCurrentToday ? 'Güne açık bir sayfa' : 'Bu gün henüz planlanmamış'}</span>
              <span className={styles.emptyDescription}>
                {isCurrentToday ? 'İlk görevini ekleyerek ritmini kur.' : 'Seçtiğin tarih için planlanmış görev bulunmuyor.'}
              </span>
            </div>
          )}

          {(completedTasks.length > 0 || institutionContents.some((item) => item.completed)) && (
            <>
              <div className={`${styles.taskSectionHeading} ${styles.completedHeading}`}>
                <span><CheckCircle size={15} />Tamamlananlar</span>
                <span className={styles.sectionCount}>
                  {completedTasks.length + institutionContents.filter((item) => item.completed).length}
                </span>
              </div>
              {institutionContents.filter((item) => item.completed).map(renderInstitutionTaskRow)}
              {completedTasks.map((task) => {
                const index = displayedTasks.indexOf(task);
                return (
                  <TaskItem
                    key={task.id}
                    task={task}
                    index={index}
                    totalTasks={displayedTasks.length}
                    isReadOnly={isReadOnly}
                    onToggle={toggleTask}
                    onUpdate={(id, updates) => updateTask(id, updates)}
                    onDelete={deleteTask}
                    onSnooze={snoozeTaskToTomorrow}
                    onMoveToDate={moveTaskToDate}
                    todayStr={todayStr}
                    onStartFocus={(t) => { setFocusTask(t); setIsFocusModalOpen(true); }}
                    onMoveUp={handleMoveUp}
                    onMoveDown={handleMoveDown}
                    onPointerDragStart={handlePointerDragStart}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                );
              })}
            </>
          )}

          {allCompleted && !isPast && (
            <div className={styles.completedAllMessage}>
              <CheckCircle size={14} />
              <span>Tüm görevler tamamlandı. Harika bir gün.</span>
            </div>
          )}
        </section>
      )}

      {quote && (
        <footer className={styles.quoteContainer}>
          <div className={styles.quoteTextCol}>
            <span className={styles.quoteText}>“{quote.text}”</span>
            <span className={styles.quoteAuthor}>— {quote.author}</span>
          </div>
          <button
            type="button"
            className={styles.quoteRefreshBtn}
            onClick={handleNextQuote}
            title="Başka bir motivasyon sözü göster"
            aria-label="Başka bir motivasyon sözü göster"
          >
            <Sparkles size={13} />
          </button>
        </footer>
      )}

      {/* Rutin Şablonları Modalı */}
      <RoutineTemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onApplyTemplate={handleApplyTemplate}
      />

      {/* Odaklanma (Pomodoro) Modalı */}
      <FocusTimerModal
        task={focusTask}
        isOpen={isFocusModalOpen}
        onClose={() => {
          setIsFocusModalOpen(false);
          setFocusTask(null);
        }}
        onTaskComplete={(taskId) => toggleTask(taskId)}
      />

      {selectionMode && selectedIds.length > 0 && (
        <div className={styles.bulkBar}>
          <span className={styles.bulkCount}>{selectedIds.length} görev seçildi</span>
          <div className={styles.bulkActions}>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={async () => {
                await bulkCompleteTasks(selectedIds);
                setSelectedIds([]);
                setSelectionMode(false);
              }}
            >
              Tamamla
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                await bulkMoveTasksToDate(selectedIds, tomorrowStr);
                setSelectedIds([]);
                setSelectionMode(false);
              }}
            >
              Yarına Ertele
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                await bulkMoveTasksToDate(selectedIds, null);
                setSelectedIds([]);
                setSelectionMode(false);
              }}
            >
              Havuza Al
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Seçili Görevleri Sil',
                  message: `${selectedIds.length} görev kalıcı olarak silinecek.`,
                  confirmLabel: 'Sil',
                  tone: 'danger',
                });
                if (!ok) return;
                await bulkDeleteTasks(selectedIds);
                setSelectedIds([]);
                setSelectionMode(false);
              }}
            >
              Sil
            </Button>
          </div>
        </div>
      )}
      {settings.ai_settings?.enabled && (
        <AiAssistantDrawer
          isOpen={aiBreakdownTaskTitle !== null}
          onClose={() => setAiBreakdownTaskTitle(null)}
          mode="breakdown-task"
          sourceText={aiBreakdownTaskTitle || ''}
        />
      )}
    </div>
  );
};
