import React, { useMemo, useState } from 'react';
import { addDays, addWeeks, format, parseISO, startOfWeek } from 'date-fns';
import { tr } from 'date-fns/locale';
import { CalendarRange, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Plus } from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { isPastDate } from '../../domain/date/dateService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import styles from './WeeklyPlannerView.module.css';

const DAILY_CAPACITY_MINUTES = 480; // 8 saatlik planlama kapasitesi

interface WeeklyPlannerViewProps {
  onOpenDayInTodayView: (dateStr: string) => void;
  onOpenWeeklyReview?: () => void;
}

export const WeeklyPlannerView: React.FC<WeeklyPlannerViewProps> = ({
  onOpenDayInTodayView,
  onOpenWeeklyReview,
}) => {
  const {
    allTasks,
    backlogTasks,
    todayStr,
    settings,
    projectsById,
    addTask,
    toggleTask,
    moveTaskToDate,
  } = useTasks();

  const [weekOffset, setWeekOffset] = useState(0);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [draftTitles, setDraftTitles] = useState<Record<string, string>>({});

  const weekStart = useMemo(() => {
    const base = startOfWeek(parseISO(todayStr), { weekStartsOn: settings.week_starts_on ?? 1 });
    return addWeeks(base, weekOffset);
  }, [todayStr, settings.week_starts_on, weekOffset]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      const dateStr = format(date, 'yyyy-MM-dd');
      return {
        dateStr,
        dayName: format(date, 'EEEE', { locale: tr }),
        shortDate: format(date, 'd MMM', { locale: tr }),
        isToday: dateStr === todayStr,
        isPast: isPastDate(dateStr, todayStr),
      };
    });
  }, [weekStart, todayStr]);

  const openBacklog = useMemo(
    () => backlogTasks.filter((t) => t.status === 'open').slice(0, 12),
    [backlogTasks]
  );

  const handleQuickAddDay = async (e: React.FormEvent, dateStr: string) => {
    e.preventDefault();
    const title = (draftTitles[dateStr] || '').trim();
    if (!title) return;
    await addTask({ title, scheduled_date: dateStr, estimated_minutes: 30 });
    setDraftTitles((prev) => ({ ...prev, [dateStr]: '' }));
  };

  const formatHoursMins = (mins: number) => {
    if (mins < 60) return `${mins} dk`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}s ${m}dk` : `${h}s`;
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Planlama"
        title="Haftalık Planlayıcı"
        subtitle="Görevleri günler arasında sürükleyip bırak, günlük iş yükü kapasiteni dengede tut."
        icon={<CalendarRange size={18} />}
        actions={
          <div className={styles.navGroup}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<ChevronLeft size={14} />}
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Önceki hafta"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setWeekOffset(0)}
            >
              Bu Hafta
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<ChevronRight size={14} />}
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Sonraki hafta"
            />
            <span className={styles.weekRangeLabel}>
              {weekDays[0].shortDate} – {weekDays[6].shortDate}
            </span>
            {onOpenWeeklyReview && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<ClipboardCheck size={14} />}
                onClick={onOpenWeeklyReview}
              >
                Haftalık İnceleme
              </Button>
            )}
          </div>
        }
      />

      {openBacklog.length > 0 && (
        <div className={styles.backlogTray}>
          <span className={styles.backlogTrayTitle}>
            Bekleme Havuzundan Günlere Sürükle ({openBacklog.length})
          </span>
          <div className={styles.backlogTrayItems}>
            {openBacklog.map((task) => (
              <div
                key={task.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/weekly-task-id', task.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className={styles.backlogDragChip}
              >
                <span>{task.title}</span>
                {task.estimated_minutes && (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
                    {task.estimated_minutes}dk
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.boardLayout}>
        {weekDays.map((day) => {
          const dayTasks = allTasks.filter((t) => t.scheduled_date === day.dateStr);
          const totalPlannedMinutes = dayTasks.reduce(
            (sum, t) => sum + (t.estimated_minutes || 30),
            0
          );
          const loadPct = Math.min(100, Math.round((totalPlannedMinutes / DAILY_CAPACITY_MINUTES) * 100));
          const loadToneClass =
            totalPlannedMinutes >= 480
              ? styles.capacityFillDanger
              : totalPlannedMinutes >= 360
              ? styles.capacityFillWarn
              : '';

          return (
            <section
              key={day.dateStr}
              className={`${styles.dayColumn} ${day.isToday ? styles.dayColumnToday : ''} ${
                dragOverDate === day.dateStr ? styles.dayColumnDragOver : ''
              }`}
              onDragOver={(e) => {
                if (day.isPast) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDragOverDate(day.dateStr);
              }}
              onDragLeave={() => {
                if (dragOverDate === day.dateStr) setDragOverDate(null);
              }}
              onDrop={async (e) => {
                e.preventDefault();
                setDragOverDate(null);
                if (day.isPast) return;
                const taskId = e.dataTransfer.getData('text/weekly-task-id');
                if (taskId) {
                  await moveTaskToDate(taskId, day.dateStr);
                }
              }}
            >
              <header className={styles.dayHeader}>
                <div className={styles.dayTitleRow}>
                  <button
                    type="button"
                    className={styles.dayNameButton}
                    onClick={() => onOpenDayInTodayView(day.dateStr)}
                    title="Günü aç"
                  >
                    {day.dayName}
                  </button>
                  {day.isToday ? (
                    <Badge tone="accent">Bugün</Badge>
                  ) : (
                    <span className={styles.dayDate}>{day.shortDate}</span>
                  )}
                </div>

                <div className={styles.capacityWrap}>
                  <div className={styles.capacityLabelRow}>
                    <span>{dayTasks.length} görev</span>
                    <span>{formatHoursMins(totalPlannedMinutes)}</span>
                  </div>
                  <div className={styles.capacityTrack}>
                    <div
                      className={`${styles.capacityFill} ${loadToneClass}`}
                      style={{ width: `${loadPct}%` }}
                    />
                  </div>
                </div>
              </header>

              <div className={styles.cardsList}>
                {dayTasks.map((task) => {
                  const isDone = task.status === 'completed';
                  const project = task.project_id ? projectsById[task.project_id] : undefined;
                  return (
                    <div
                      key={task.id}
                      draggable={!day.isPast}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/weekly-task-id', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      className={`${styles.taskCard} ${isDone ? styles.cardDone : ''}`}
                    >
                      <button
                        type="button"
                        disabled={day.isPast}
                        className={`${styles.cardCheck} ${isDone ? styles.cardCheckDone : ''}`}
                        onClick={() => toggleTask(task.id)}
                        aria-label={isDone ? 'Yeniden aç' : 'Tamamla'}
                      >
                        {isDone && <Check size={10} />}
                      </button>

                      <div className={styles.cardBody}>
                        <span className={`${styles.cardTitle} ${isDone ? styles.cardTitleDone : ''}`}>
                          {task.title}
                        </span>
                        {(task.reminder_at || task.estimated_minutes || project) && (
                          <div className={styles.cardMeta}>
                            {project && (
                              <span
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: '50%',
                                  backgroundColor: project.color,
                                }}
                              />
                            )}
                            {task.reminder_at && <span>{task.reminder_at}</span>}
                            {task.estimated_minutes && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                <Clock size={9} />
                                {task.estimated_minutes}dk
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!day.isPast && (
                <form className={styles.quickAddForm} onSubmit={(e) => handleQuickAddDay(e, day.dateStr)}>
                  <input
                    type="text"
                    className={styles.quickAddInput}
                    placeholder="+ Görev..."
                    value={draftTitles[day.dateStr] || ''}
                    onChange={(e) =>
                      setDraftTitles((prev) => ({ ...prev, [day.dateStr]: e.target.value }))
                    }
                  />
                  <Button type="submit" size="sm" variant="ghost" icon={<Plus size={12} />} aria-label="Ekle" />
                </form>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
