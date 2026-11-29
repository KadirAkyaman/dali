import React, { useMemo, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { Task } from '../../types/task';
import { ProjectMilestone } from '../../types/project';
import { Button } from '../../components/ui/Button';
import styles from './ProjectTimelineView.module.css';

interface ProjectTimelineViewProps {
  tasks: Task[];
  milestones: ProjectMilestone[];
  todayStr: string;
  projectColor: string;
  onUpdateTaskDate: (taskId: string, newDate: string) => void;
  onToggleTask: (taskId: string) => void;
}

const WINDOW_DAYS = 18;

export const ProjectTimelineView: React.FC<ProjectTimelineViewProps> = ({
  tasks,
  milestones,
  todayStr,
  projectColor,
  onUpdateTaskDate,
  onToggleTask,
}) => {
  const [offsetDays, setOffsetDays] = useState(-3);

  const days = useMemo(() => {
    const base = parseISO(todayStr);
    return Array.from({ length: WINDOW_DAYS }, (_, idx) => {
      const dt = addDays(base, offsetDays + idx);
      const iso = format(dt, 'yyyy-MM-dd');
      return {
        iso,
        dayNum: format(dt, 'd'),
        weekday: format(dt, 'EEE', { locale: tr }),
        monthLabel: format(dt, 'MMM', { locale: tr }),
        isToday: iso === todayStr,
      };
    });
  }, [todayStr, offsetDays]);

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.scheduled_date),
    [tasks]
  );

  const timelineRows = useMemo(() => {
    const taskRows = tasks
      .filter((t) => Boolean(t.scheduled_date))
      .map((t) => ({
        id: `t-${t.id}`,
        rawId: t.id,
        kind: 'task' as const,
        title: t.title,
        date: t.scheduled_date!,
        completed: t.status === 'completed',
        priority: t.priority || null,
      }));

    const msRows = milestones
      .filter((m) => Boolean(m.due_date))
      .map((m) => ({
        id: `m-${m.id}`,
        rawId: m.id,
        kind: 'milestone' as const,
        title: m.title,
        date: m.due_date!,
        completed: m.completed,
        priority: null,
      }));

    return [...msRows, ...taskRows].sort((a, b) => a.date.localeCompare(b.date));
  }, [tasks, milestones]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.controls}>
        <div className={styles.rangeLabel}>
          <Calendar size={14} />
          <span>
            {days[0]?.dayNum} {days[0]?.monthLabel} — {days[days.length - 1]?.dayNum}{' '}
            {days[days.length - 1]?.monthLabel}
          </span>
        </div>
        <div className={styles.navBtns}>
          <Button
            size="sm"
            variant="secondary"
            icon={<ChevronLeft size={13} />}
            onClick={() => setOffsetDays((d) => d - 7)}
          >
            Önceki
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOffsetDays(-3)}>
            Bugün
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<ChevronRight size={13} />}
            onClick={() => setOffsetDays((d) => d + 7)}
          >
            Sonraki
          </Button>
        </div>
      </div>

      <div className={styles.scrollBox}>
        <div className={styles.grid}>
          <div className={styles.headerRow}>
            <div className={styles.labelColHeader}>Görev / Kilometre Taşı</div>
            <div className={styles.daysHeader}>
              {days.map((d) => (
                <div
                  key={d.iso}
                  className={`${styles.dayCell} ${d.isToday ? styles.dayCellToday : ''}`}
                >
                  <span className={styles.dayWeekday}>{d.weekday}</span>
                  <span className={styles.dayNum}>{d.dayNum}</span>
                </div>
              ))}
            </div>
          </div>

          {timelineRows.length === 0 ? (
            <div className={styles.emptyRow}>
              Zaman çizelgesinde gösterilecek tarihli görev veya kilometre taşı yok.
            </div>
          ) : (
            timelineRows.map((row) => {
              const dayIdx = days.findIndex((d) => d.iso === row.date);
              const isOverdue = !row.completed && row.date < todayStr;
              return (
                <div key={row.id} className={styles.dataRow}>
                  <div className={styles.labelCol}>
                    {row.kind === 'milestone' ? (
                      <Flag size={13} style={{ color: projectColor, flexShrink: 0 }} />
                    ) : (
                      <button
                        type="button"
                        className={styles.rowCheck}
                        onClick={() => onToggleTask(row.rawId)}
                        title="Tamamlandı olarak işaretle"
                      >
                        <CheckCircle2
                          size={13}
                          color={row.completed ? 'var(--success)' : 'var(--text-tertiary)'}
                        />
                      </button>
                    )}
                    <span
                      className={`${styles.rowTitle} ${row.completed ? styles.rowTitleDone : ''}`}
                      title={row.title}
                    >
                      {row.title}
                    </span>
                    <span className={styles.rowDate}>{row.date.slice(5)}</span>
                  </div>

                  <div className={styles.daysTrack}>
                    {days.map((d) => (
                      <div
                        key={d.iso}
                        className={`${styles.trackSlot} ${d.isToday ? styles.trackSlotToday : ''}`}
                        onClick={() => {
                          if (row.kind === 'task') {
                            onUpdateTaskDate(row.rawId, d.iso);
                          }
                        }}
                        title={row.kind === 'task' ? `${d.iso} tarihine taşı` : undefined}
                      />
                    ))}

                    {dayIdx >= 0 && (
                      <div
                        className={`${styles.barPill} ${
                          row.completed
                            ? styles.barDone
                            : isOverdue
                              ? styles.barOverdue
                              : ''
                        }`}
                        style={{
                          left: `calc(${(dayIdx / WINDOW_DAYS) * 100}% + 3px)`,
                          width: `calc(${(1 / WINDOW_DAYS) * 100}% - 6px)`,
                          backgroundColor:
                            row.completed || isOverdue ? undefined : projectColor,
                        }}
                        title={`${row.title} (${row.date})`}
                      >
                        {row.kind === 'milestone' ? '◆' : '●'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {unscheduledTasks.length > 0 && (
        <div className={styles.unscheduledBox}>
          <div className={styles.unscheduledTitle}>
            Tarihsiz Havuz Görevleri ({unscheduledTasks.length}) — Bugüne eklemek için tıkla
          </div>
          <div className={styles.unscheduledList}>
            {unscheduledTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                className={styles.unscheduledChip}
                onClick={() => onUpdateTaskDate(t.id, todayStr)}
              >
                + {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
