import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckSquare,
  Clock,
  Inbox,
  Plus,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import { addDays, format, parseISO } from 'date-fns';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { TaskPriority } from '../../types/task';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { ModernPrioritySelect } from '../../components/ui/ModernPrioritySelect';
import { ModernProjectSelect } from '../../components/ui/ModernProjectSelect';
import styles from './BacklogView.module.css';

const ESTIMATE_PRESETS = [15, 30, 45, 60, 90] as const;

export const BacklogView: React.FC<{ onOpenToday?: () => void }> = ({ onOpenToday }) => {
  const {
    backlogTasks,
    todayStr,
    projectsById,
    addTask,
    toggleTask,
    deleteTask,
    moveTaskToDate,
    bulkCompleteTasks,
    bulkMoveTasksToDate,
    bulkDeleteTasks,
  } = useTasks();
  const { confirm } = useDialog();

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | null>(30);
  const [filterMode, setFilterMode] = useState<'open' | 'completed' | 'all'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const tomorrowStr = useMemo(
    () => format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd'),
    [todayStr]
  );

  const openCount = backlogTasks.filter((t) => t.status === 'open').length;

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return backlogTasks.filter((t) => {
      if (filterMode === 'open' && t.status !== 'open') return false;
      if (filterMode === 'completed' && t.status !== 'completed') return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [backlogTasks, filterMode, searchQuery]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    await addTask({
      title: clean,
      scheduled_date: null,
      priority: priority || null,
      project_id: projectId,
      estimated_minutes: estimatedMinutes,
    });
    setTitle('');
    setPriority('');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    const ok = await confirm({
      title: 'Seçili Görevleri Sil',
      message: `${selectedIds.length} görev Bekleme Havuzundan kalıcı olarak silinecek.`,
      confirmLabel: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    await bulkDeleteTasks(selectedIds);
    setSelectedIds([]);
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Planlama"
        title="Bekleme Havuzu"
        subtitle="Henüz günü belirlenmemiş fikirlerini ve yapılacakları topla, hazır olunca takvime aktar."
        icon={<Inbox size={18} />}
        badge={<Badge tone="accent">{openCount} bekleyen</Badge>}
      />

      <form className={styles.composerCard} onSubmit={handleAdd}>
        <div className={styles.composerRow}>
          <input
            type="text"
            className={styles.titleInput}
            placeholder="Tarihsiz bir görev veya fikir ekle..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Havuza görev ekle"
          />
          <Button type="submit" variant="primary" size="md" icon={<Plus size={14} />}>
            Havuza Ekle
          </Button>
        </div>

        <div className={styles.composerControls}>
          <div className={styles.controlGroup}>
            <ModernPrioritySelect value={priority} onChange={setPriority} />
            <ModernProjectSelect value={projectId} onChange={setProjectId} />
          </div>

          <div className={styles.controlGroup}>
            {ESTIMATE_PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                className={`${styles.estChip} ${
                  estimatedMinutes === min ? styles.estChipActive : ''
                }`}
                onClick={() => setEstimatedMinutes(estimatedMinutes === min ? null : min)}
              >
                {min} dk
              </button>
            ))}
          </div>
        </div>
      </form>

      <div className={styles.toolbar}>
        <SegmentedControl
          ariaLabel="Havuz filtresi"
          value={filterMode}
          onChange={setFilterMode}
          options={[
            { value: 'open', label: `Açık (${openCount})` },
            { value: 'completed', label: 'Tamamlanan' },
            { value: 'all', label: 'Tümü' },
          ]}
        />

        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Havuzda ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {visibleTasks.length === 0 ? (
        <EmptyState
          icon={<Inbox size={20} />}
          title="Bekleme Havuzu temiz"
          description="Gün içinde aklına gelen ama tarihi henüz netleşmemiş işleri burada biriktirebilirsin."
        />
      ) : (
        <div className={styles.list}>
          {visibleTasks.map((task) => {
            const selected = selectedIds.includes(task.id);
            const project = task.project_id ? projectsById[task.project_id] : undefined;
            const isDone = task.status === 'completed';

            return (
              <div
                key={task.id}
                className={`${styles.row} ${selected ? styles.rowSelected : ''}`}
              >
                <button
                  type="button"
                  className={`${styles.selectBox} ${selected ? styles.selectBoxChecked : ''}`}
                  onClick={() => toggleSelect(task.id)}
                  aria-label="Görevi toplu işlem için seç"
                  aria-pressed={selected}
                >
                  {selected && <Check size={12} />}
                </button>

                <button
                  type="button"
                  className={`${styles.statusCircle} ${isDone ? styles.statusCircleDone : ''}`}
                  onClick={() => toggleTask(task.id)}
                  aria-label={isDone ? 'Görevi yeniden aç' : 'Görevi tamamla'}
                >
                  {isDone && <Check size={12} />}
                </button>

                <div className={styles.mainInfo}>
                  <span className={`${styles.rowTitle} ${isDone ? styles.rowTitleDone : ''}`}>
                    {task.title}
                  </span>
                  <div className={styles.metaRow}>
                    {project && (
                      <span className={styles.metaPill} style={{ borderColor: `${project.color}55` }}>
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: project.color,
                          }}
                        />
                        {project.name}
                      </span>
                    )}
                    {task.priority && (
                      <span className={styles.metaPill}>
                        {task.priority === 'high' ? 'Yüksek' : task.priority === 'medium' ? 'Orta' : 'Düşük'}
                      </span>
                    )}
                    {task.estimated_minutes && (
                      <span className={styles.metaPill}>
                        <Clock size={11} />
                        {task.estimated_minutes} dk
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.actions}>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Sun size={12} />}
                    onClick={async () => {
                      await moveTaskToDate(task.id, todayStr);
                      if (onOpenToday) onOpenToday();
                    }}
                  >
                    Bugüne Al
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={<CalendarPlus size={12} />}
                    onClick={() => moveTaskToDate(task.id, tomorrowStr)}
                  >
                    Yarın
                  </Button>
                  <input
                    type="date"
                    min={todayStr}
                    aria-label="Belirli bir tarihe ata"
                    className={styles.datePicker}
                    onChange={(e) => {
                      if (e.target.value) {
                        moveTaskToDate(task.id, e.target.value);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={13} />}
                    aria-label="Görevi sil"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Görevi Sil',
                        message: `"${task.title}" Bekleme Havuzundan silinecek.`,
                        confirmLabel: 'Sil',
                        tone: 'danger',
                      });
                      if (ok) await deleteTask(task.id);
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className={styles.bulkBar}>
          <span className={styles.bulkLabel}>
            <CheckSquare size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {selectedIds.length} görev seçildi
          </span>
          <div className={styles.bulkActions}>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                await bulkMoveTasksToDate(selectedIds, todayStr);
                setSelectedIds([]);
              }}
            >
              Bugüne Planla
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                await bulkMoveTasksToDate(selectedIds, tomorrowStr);
                setSelectedIds([]);
              }}
            >
              Yarına Planla
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={async () => {
                await bulkCompleteTasks(selectedIds);
                setSelectedIds([]);
              }}
            >
              Tamamla
            </Button>
            <Button type="button" size="sm" variant="danger" onClick={handleBulkDelete}>
              Sil
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Temizle
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
