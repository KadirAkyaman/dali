import React, { useMemo } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  CloudRain,
  Waves,
  Check,
  ChevronDown,
  Timer,
  CircleDollarSign,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useTasks } from '../../app/providers/TaskProvider';
import { useFocus } from '../../app/providers/FocusProvider';
import { localClientRepository } from '../../repositories/localClientRepository';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { CircularProgressRing } from '../../components/charts/CircularProgressRing';
import styles from './FocusView.module.css';

const FOCUS_PRESETS = [15, 25, 45, 60] as const;

export const FocusView: React.FC = () => {
  const { allTasks, todayStr, toggleTask, projectsById } = useTasks();
  const {
    mode,
    durationMinutes,
    timeLeft,
    totalSeconds,
    isRunning,
    selectedTaskId,
    billable,
    clientId,
    soundMode,
    sessions,
    focusSessionCount,
    totalFocusMinutes,
    setMode,
    setDurationMinutes,
    setSelectedTaskId,
    setSelectedProjectId,
    setBillable,
    setClientId,
    setSoundMode,
    togglePlay,
    reset,
  } = useFocus();

  const openTasks = useMemo(
    () => allTasks.filter((t) => t.scheduled_date === todayStr && t.status === 'open'),
    [allTasks, todayStr]
  );

  const selectedTask = useMemo(
    () => (selectedTaskId ? allTasks.find((t) => t.id === selectedTaskId) || null : null),
    [allTasks, selectedTaskId]
  );

  const clients = useMemo(
    () => localClientRepository.getClients().filter((c) => c.status === 'active'),
    []
  );

  const clientsById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of clients) map[c.id] = c.name;
    return map;
  }, [clients]);

  const tasksById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of allTasks) map[t.id] = t.title;
    return map;
  }, [allTasks]);

  const billableMinutes = useMemo(
    () =>
      sessions
        .filter((s) => s.mode === 'focus' && s.billable)
        .reduce((sum, s) => sum + (s.duration_minutes || 0), 0),
    [sessions]
  );

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const progress = totalSeconds > 0 ? 1 - timeLeft / totalSeconds : 0;

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Çalışma Alanı"
        title="Odak Modu"
        subtitle="Kalıcı zamanlayıcı başka sekmelere geçsen de arka planda çalışmaya devam eder."
        icon={<Timer size={18} />}
        badge={isRunning ? <Badge tone="accent">Sayaç aktif</Badge> : undefined}
      />

      <div className={styles.timerCard}>
        <div className={styles.modeGroup}>
          <button
            type="button"
            className={`${styles.modeButton} ${mode === 'focus' ? styles.modeButtonActive : ''}`}
            onClick={() => setMode('focus')}
          >
            Odak ({durationMinutes} dk)
          </button>
          <button
            type="button"
            className={`${styles.modeButton} ${mode === 'short_break' ? styles.modeButtonActive : ''}`}
            onClick={() => setMode('short_break')}
          >
            Kısa Mola (5 dk)
          </button>
          <button
            type="button"
            className={`${styles.modeButton} ${mode === 'long_break' ? styles.modeButtonActive : ''}`}
            onClick={() => setMode('long_break')}
          >
            Uzun Mola (15 dk)
          </button>
        </div>

        {mode === 'focus' && (
          <div className={styles.durationRow}>
            {FOCUS_PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                className={`${styles.durPill} ${durationMinutes === min ? styles.durPillActive : ''}`}
                onClick={() => setDurationMinutes(min)}
              >
                {min} dk
              </button>
            ))}
          </div>
        )}

        <div className={styles.bindingBar}>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className={styles.taskSelector}>
                {selectedTask ? (
                  <>
                    {selectedTask.icon && <DynamicIcon name={selectedTask.icon} size={13} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedTask.title}
                    </span>
                  </>
                ) : (
                  <span>Bir göreve bağla (Opsiyonel)</span>
                )}
                <ChevronDown size={13} style={{ opacity: 0.6 }} />
              </button>
            </DropdownMenu.Trigger>

            <DropdownMenu.Portal>
              <DropdownMenu.Content
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  border: '1px solid var(--border-focus)',
                  borderRadius: 'var(--radius-md)',
                  padding: '6px',
                  boxShadow: 'var(--shadow-popover)',
                  minWidth: '240px',
                  maxWidth: '300px',
                  zIndex: 1000,
                }}
                sideOffset={6}
              >
                <DropdownMenu.Item
                  style={{
                    padding: '6px 8px',
                    fontSize: '12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                  }}
                  onSelect={() => {
                    setSelectedTaskId(null);
                    setSelectedProjectId(null);
                  }}
                >
                  Serbest Odaklanma
                </DropdownMenu.Item>
                {openTasks.map((t) => (
                  <DropdownMenu.Item
                    key={t.id}
                    style={{
                      padding: '6px 8px',
                      fontSize: '12px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: 'var(--text-primary)',
                    }}
                    onSelect={() => {
                      setSelectedTaskId(t.id);
                      setSelectedProjectId(t.project_id || null);
                    }}
                  >
                    <span>{t.title}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {mode === 'focus' && (
            <>
              <button
                type="button"
                className={`${styles.billableToggle} ${billable ? styles.billableToggleActive : ''}`}
                onClick={() => setBillable(!billable)}
                aria-pressed={billable}
              >
                <CircleDollarSign size={13} />
                <span>Faturalanabilir</span>
              </button>

              {billable && clients.length > 0 && (
                <select
                  className={styles.clientSelect}
                  value={clientId || ''}
                  onChange={(e) => setClientId(e.target.value || null)}
                  aria-label="Müşteri seçimi"
                >
                  <option value="">Müşteri seç...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>

        <CircularProgressRing size={236} strokeWidth={8} progress={progress}>
          <div className={styles.ringInner}>
            <div className={styles.timerNumber}>{formattedTime}</div>
            <span className={styles.timerLabel}>
              {mode === 'focus' ? 'Derin Odak' : mode === 'short_break' ? 'Kısa Mola' : 'Uzun Mola'}
            </span>
          </div>
        </CircularProgressRing>

        <div className={styles.actionsRow}>
          <button type="button" className={styles.resetBtn} onClick={reset} title="Sıfırla">
            <RotateCcw size={16} />
          </button>

          <button
            type="button"
            className={styles.playBtn}
            onClick={togglePlay}
            title={isRunning ? 'Duraklat' : 'Başlat'}
          >
            {isRunning ? <Pause size={24} /> : <Play size={24} style={{ marginLeft: 3 }} />}
          </button>

          {selectedTask && (
            <button
              type="button"
              className={styles.resetBtn}
              onClick={() => {
                toggleTask(selectedTask.id);
                setSelectedTaskId(null);
              }}
              title="Görevi Tamamla"
            >
              <Check size={16} color="var(--success)" strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.ambientCard}>
        <span className={styles.ambientTitle}>
          <Volume2 size={15} color="var(--accent)" />
          <span>Arka Plan Ambiyansı</span>
        </span>

        <div className={styles.soundPills}>
          <button
            type="button"
            className={`${styles.soundPill} ${soundMode === 'off' ? styles.soundPillActive : ''}`}
            onClick={() => setSoundMode('off')}
          >
            <VolumeX size={12} />
            <span>Sessiz</span>
          </button>
          <button
            type="button"
            className={`${styles.soundPill} ${soundMode === 'rain' ? styles.soundPillActive : ''}`}
            onClick={() => setSoundMode('rain')}
          >
            <CloudRain size={12} />
            <span>Yağmur</span>
          </button>
          <button
            type="button"
            className={`${styles.soundPill} ${soundMode === 'waves' ? styles.soundPillActive : ''}`}
            onClick={() => setSoundMode('waves')}
          >
            <Waves size={12} />
            <span>Okyanus</span>
          </button>
        </div>
      </div>

      <div className={styles.statsRow}>
        <div className={styles.statBox}>
          <span className={styles.statValue}>{focusSessionCount}</span>
          <span className={styles.statLabel}>Tamamlanan Seans</span>
        </div>
        <div className={styles.statBox}>
          <span className={styles.statValue}>{totalFocusMinutes} dk</span>
          <span className={styles.statLabel}>Toplam Odak Süresi</span>
        </div>
        <div className={styles.statBox}>
          <span className={styles.statValue}>{billableMinutes} dk</span>
          <span className={styles.statLabel}>Faturalanabilir Süre</span>
        </div>
      </div>

      <div className={styles.historyCard}>
        <h2 className={styles.historyTitle}>Son Odak Seansları ({sessions.length})</h2>
        {sessions.length === 0 ? (
          <span className={styles.statLabel}>Henüz kaydedilmiş odak seansı yok.</span>
        ) : (
          <div className={styles.historyList}>
            {sessions.slice(0, 8).map((s) => {
              const title = s.task_id
                ? tasksById[s.task_id] || 'Görev seansı'
                : s.project_id && projectsById[s.project_id]
                ? projectsById[s.project_id].name
                : 'Serbest Odaklanma';
              const clientName = s.client_id ? clientsById[s.client_id] : null;
              return (
                <div key={s.id} className={styles.historyRow}>
                  <div className={styles.historyMain}>
                    <span className={styles.historyName}>{title}</span>
                    <span className={styles.historySub}>
                      {s.completed_at.slice(0, 16).replace('T', ' ')}
                      {clientName ? ` · ${clientName}` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {s.billable && <Badge tone="success">Faturalanabilir</Badge>}
                    <Badge tone="accent">{s.duration_minutes} dk</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
