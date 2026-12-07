import React, { useMemo, useRef, useState } from 'react';
import { Check, Clock, Plus, Timer, X } from 'lucide-react';
import { Task } from '../../types/task';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { Button } from '../../components/ui/Button';
import { useTasks } from '../../app/providers/TaskProvider';
import {
  buildTimeboxLayouts,
  minutesToTimeString,
  snapMinutesToQuarterHour,
} from '../../domain/timebox/timeboxLayout';
import styles from './TimeboxView.module.css';
import { ModernSelect } from '../../components/ui/ModernSelect';

interface TimeboxViewProps {
  tasks: Task[];
  isToday: boolean;
  isReadOnly?: boolean;
  onToggleTask: (taskId: string) => Promise<void>;
  onUpdateTask: (taskId: string, updates: Partial<Task>) => Promise<void>;
  onAddTaskAtHour: (hourStr: string, title?: string, estimatedMinutes?: number) => Promise<void> | void;
  onStartFocus?: (task: Task) => void;
}

const DAY_START = 7 * 60;
const DAY_END = 23 * 60;
const HOURS = Array.from({ length: 16 }, (_, idx) => `${String(idx + 7).padStart(2, '0')}:00`);

export const TimeboxView: React.FC<TimeboxViewProps> = ({
  tasks,
  isToday,
  isReadOnly = false,
  onToggleTask,
  onUpdateTask,
  onAddTaskAtHour,
  onStartFocus,
}) => {
  const { settings } = useTasks();
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null);
  const [resizingPreview, setResizingPreview] = useState<{ taskId: string; minutes: number } | null>(null);
  const [inlineSlotMinutes, setInlineSlotMinutes] = useState<number | null>(null);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineDuration, setInlineDuration] = useState(45);
  const canvasRef = useRef<HTMLDivElement>(null);

  const formatClock = (hhmm: string) => {
    if (settings.time_format !== '12h') return hhmm;
    const [hStr, mStr] = hhmm.split(':');
    const h = parseInt(hStr, 10);
    if (Number.isNaN(h)) return hhmm;
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mStr || '00'} ${period}`;
  };

  const adjustedTasks = useMemo(() => {
    if (!resizingPreview) return tasks;
    return tasks.map((t) =>
      t.id === resizingPreview.taskId ? { ...t, estimated_minutes: resizingPreview.minutes } : t
    );
  }, [tasks, resizingPreview]);

  const { positioned, unscheduled } = useMemo(
    () => buildTimeboxLayouts(adjustedTasks, DAY_START, DAY_END),
    [adjustedTasks]
  );

  const computeMinutesFromPointerY = (clientY: number): number => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return DAY_START;
    const relY = Math.max(0, Math.min(rect.height - 15, clientY - rect.top));
    return Math.min(DAY_END - 15, Math.max(DAY_START, snapMinutesToQuarterHour(DAY_START + relY)));
  };

  const handleCanvasDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const draggedTaskId = e.dataTransfer.getData('text/timebox-task-id');
    if (!draggedTaskId) return;
    const targetMinutes = computeMinutesFromPointerY(e.clientY);
    await onUpdateTask(draggedTaskId, { reminder_at: minutesToTimeString(targetMinutes) });
    setAssigningTaskId(null);
  };

  const handleStartResize = (e: React.PointerEvent, task: Task, baseDuration: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    let latestMinutes = baseDuration;

    const onMove = (ev: PointerEvent) => {
      const deltaY = ev.clientY - startY;
      const next = Math.max(15, Math.min(240, snapMinutesToQuarterHour(baseDuration + deltaY)));
      latestMinutes = next;
      setResizingPreview({ taskId: task.id, minutes: next });
    };

    const onUp = async () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizingPreview(null);
      if (latestMinutes !== baseDuration) {
        await onUpdateTask(task.id, { estimated_minutes: latestMinutes });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCreateInline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inlineSlotMinutes === null || !inlineTitle.trim()) return;
    await onAddTaskAtHour(minutesToTimeString(inlineSlotMinutes), inlineTitle.trim(), inlineDuration);
    setInlineTitle('');
    setInlineSlotMinutes(null);
  };

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const isCurrentTimeVisible = isToday && currentMinutes >= DAY_START && currentMinutes <= DAY_END;

  return (
    <div className={styles.container}>
      {unscheduled.length > 0 && (
        <div className={styles.unscheduledSection}>
          <div className={styles.unscheduledHeader}>
            <span>Zamanı Belirlenmemiş Görevler ({unscheduled.length})</span>
            <span className={styles.hintBadge}>
              {assigningTaskId ? 'Takvimde yer seç' : 'Sürükleyip saat aralığına bırak'}
            </span>
          </div>
          <div className={styles.unscheduledChips}>
            {unscheduled.map((task) => {
              const isSelected = assigningTaskId === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/timebox-task-id', task.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() => setAssigningTaskId(isSelected ? null : task.id)}
                  className={`${styles.unscheduledChip} ${isSelected ? styles.unscheduledChipSelected : ''}`}
                >
                  {task.icon && <DynamicIcon name={task.icon} size={12} />}
                  <span>{task.title}</span>
                  {task.estimated_minutes && <span className={styles.chipEst}>{task.estimated_minutes}dk</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className={styles.timelineShell}>
        <div className={styles.hoursAxis}>
          {HOURS.map((hour) => (
            <div key={hour} className={styles.hourLabelCell}>
              {formatClock(hour)}
            </div>
          ))}
        </div>

        <div
          ref={canvasRef}
          className={styles.gridCanvas}
          onDragOver={(e) => {
            if (isReadOnly) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(e) => {
            if (isReadOnly) return;
            handleCanvasDrop(e);
          }}
        >
          {HOURS.map((hour, idx) => {
            const slotStart = DAY_START + idx * 60;
            return (
              <div
                key={hour}
                className={styles.hourRowSlot}
                onClick={async (e) => {
                  if (isReadOnly) return;
                  if (assigningTaskId) {
                    const targetMin = computeMinutesFromPointerY(e.clientY);
                    await onUpdateTask(assigningTaskId, { reminder_at: minutesToTimeString(targetMin) });
                    setAssigningTaskId(null);
                  } else {
                    setInlineSlotMinutes(slotStart);
                    setInlineTitle('');
                  }
                }}
              >
                <div className={styles.halfHourLine} />
                {!isReadOnly && (
                  <span className={styles.slotHint}>
                    {assigningTaskId ? `${formatClock(hour)} saatine ata` : '+ Görev ekle'}
                  </span>
                )}
              </div>
            );
          })}

          {isCurrentTimeVisible && (
            <div className={styles.nowLine} style={{ top: `${currentMinutes - DAY_START}px` }}>
              <span className={styles.nowDot} />
            </div>
          )}

          {inlineSlotMinutes !== null && (
            <form
              className={styles.inlineCreator}
              style={{ top: `${Math.min(DAY_END - DAY_START - 60, inlineSlotMinutes - DAY_START)}px` }}
              onSubmit={handleCreateInline}
              onClick={(e) => e.stopPropagation()}
            >
              <Clock size={13} style={{ color: 'var(--accent)' }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)' }}>
                {formatClock(minutesToTimeString(inlineSlotMinutes))}
              </span>
              <input
                type="text"
                autoFocus
                placeholder="Saatli görev adı..."
                value={inlineTitle}
                onChange={(e) => setInlineTitle(e.target.value)}
                className={styles.inlineInput}
              />
              <ModernSelect
                size="sm"
                ariaLabel="Süre seçimi"
                value={String(inlineDuration)}
                onChange={(val) => setInlineDuration(Number(val))}
                options={[
                  { value: '15', label: '15 dk' },
                  { value: '30', label: '30 dk' },
                  { value: '45', label: '45 dk' },
                  { value: '60', label: '60 dk' },
                  { value: '90', label: '90 dk' },
                  { value: '120', label: '120 dk' },
                ]}
              />
              <Button type="submit" size="sm" variant="primary" icon={<Plus size={12} />}>
                Ekle
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                icon={<X size={13} />}
                onClick={() => setInlineSlotMinutes(null)}
              />
            </form>
          )}

          <div className={styles.blocksLayer}>
            {positioned.map((block) => {
              const { task, startMinutes, durationMinutes, lane, laneCount } = block;
              const topPx = startMinutes - DAY_START;
              const heightPx = Math.max(28, durationMinutes);
              const widthPct = 100 / laneCount;
              const leftPct = lane * widthPct;
              const isDone = task.status === 'completed';

              return (
                <div
                  key={task.id}
                  draggable={!isReadOnly}
                  onDragStart={(e) => {
                    if (isReadOnly) return;
                    e.dataTransfer.setData('text/timebox-task-id', task.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`${styles.timeBlock} ${isDone ? styles.timeBlockCompleted : ''}`}
                  style={{
                    top: `${topPx}px`,
                    height: `${heightPx}px`,
                    left: `calc(${leftPct}% + 2px)`,
                    width: `calc(${widthPct}% - 4px)`,
                  }}
                >
                  <div className={styles.blockHeader}>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      className={`${styles.blockCheck} ${isDone ? styles.blockCheckDone : ''}`}
                      onClick={() => !isReadOnly && onToggleTask(task.id)}
                      aria-label={isDone ? 'Yeniden aç' : 'Tamamla'}
                    >
                      {isDone && <Check size={10} />}
                    </button>
                    <span className={`${styles.blockTitle} ${isDone ? styles.blockTitleDone : ''}`}>
                      {task.title}
                    </span>
                    {onStartFocus && !isDone && !isReadOnly && (
                      <button
                        type="button"
                        className={styles.blockAction}
                        onClick={() => onStartFocus(task)}
                        title="Odaklan"
                      >
                        <Timer size={12} />
                      </button>
                    )}
                  </div>

                  {heightPx >= 42 && (
                    <div className={styles.blockMeta}>
                      <span>
                        {formatClock(minutesToTimeString(startMinutes))} –{' '}
                        {formatClock(minutesToTimeString(startMinutes + durationMinutes))}
                      </span>
                      <span>{durationMinutes} dk</span>
                    </div>
                  )}

                  {!isReadOnly && (
                    <div
                      className={styles.resizeHandle}
                      title="Süreyi ayarlamak için sürükle (15 dk adımlarla)"
                      onPointerDown={(e) => handleStartResize(e, task, durationMinutes)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
