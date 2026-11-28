import React, { useEffect } from 'react';
import { Play, Pause, RotateCcw, X, Sparkles } from 'lucide-react';
import { Task } from '../../types/task';
import { useFocus } from '../../app/providers/FocusProvider';
import styles from './FocusTimerModal.module.css';

interface FocusTimerModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onTaskComplete?: (taskId: string) => void;
}

export const FocusTimerModal: React.FC<FocusTimerModalProps> = ({
  task,
  isOpen,
  onClose,
  onTaskComplete,
}) => {
  const {
    mode,
    timeLeft,
    isRunning,
    selectedTaskId,
    setMode,
    setSelectedTaskId,
    setSelectedProjectId,
    togglePlay,
    reset,
  } = useFocus();

  useEffect(() => {
    if (isOpen && task && task.id !== selectedTaskId) {
      setSelectedTaskId(task.id);
      setSelectedProjectId(task.project_id || null);
    }
  }, [isOpen, task, selectedTaskId, setSelectedTaskId, setSelectedProjectId]);

  if (!isOpen) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.headerTitle}>
            <Sparkles size={14} color="var(--accent)" /> Odak Sayacı
          </span>
          <button type="button" className={styles.closeBtn} onClick={onClose} title="Küçült (Arka planda devam eder)">
            <X size={16} />
          </button>
        </div>

        <div className={styles.modeSelector}>
          <button
            type="button"
            className={`${styles.modeTab} ${mode === 'focus' ? styles.modeTabActive : ''}`}
            onClick={() => setMode('focus')}
          >
            Odaklanma
          </button>
          <button
            type="button"
            className={`${styles.modeTab} ${mode !== 'focus' ? styles.modeTabActive : ''}`}
            onClick={() => setMode('short_break')}
          >
            Kısa Mola (5 dk)
          </button>
        </div>

        <div className={styles.timerDisplay}>
          <span className={styles.timerDigits}>{formattedTime}</span>
          {task && <span className={styles.taskContext}>{task.title}</span>}
        </div>

        <div className={styles.controls}>
          <button type="button" className={styles.secondaryBtn} onClick={reset} title="Sıfırla">
            <RotateCcw size={16} />
          </button>

          <button type="button" className={styles.primaryBtn} onClick={togglePlay}>
            {isRunning ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
            <span>{isRunning ? 'Duraklat' : 'Başlat'}</span>
          </button>

          {task && onTaskComplete && (
            <button
              type="button"
              className={styles.completeTaskBtn}
              onClick={() => {
                onTaskComplete(task.id);
                onClose();
              }}
              title="Görevi tamamlandı olarak işaretle"
            >
              Bitir
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
