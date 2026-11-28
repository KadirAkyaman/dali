import React, { useMemo, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { ArrowRight, Check, Inbox, MoonStar, Plus } from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { persistCollection } from '../../services/storageBridge';
import { DaliNote } from '../../types/note';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import styles from './DailyShutdownModal.module.css';

interface DailyShutdownModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyShutdownModal: React.FC<DailyShutdownModalProps> = ({ isOpen, onClose }) => {
  const {
    allTasks,
    todayStr,
    toggleTask,
    moveTaskToDate,
    bulkMoveTasksToDate,
    addTask,
    setFeedback,
  } = useTasks();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [tomorrowDraft, setTomorrowDraft] = useState('');
  const [reflection, setReflection] = useState('');

  const tomorrowStr = useMemo(
    () => format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd'),
    [todayStr]
  );

  const todayTasks = useMemo(
    () => allTasks.filter((t) => t.scheduled_date === todayStr),
    [allTasks, todayStr]
  );
  const openToday = useMemo(() => todayTasks.filter((t) => t.status === 'open'), [todayTasks]);
  const completedToday = useMemo(
    () => todayTasks.filter((t) => t.status === 'completed'),
    [todayTasks]
  );

  const tomorrowTasks = useMemo(
    () =>
      allTasks.filter(
        (t) => t.scheduled_date === tomorrowStr && t.status === 'open'
      ),
    [allTasks, tomorrowStr]
  );

  const todayFocusMinutes = useMemo(() => {
    return localFocusRepository
      .getFocusSessions()
      .filter((s) => s.started_at?.slice(0, 10) === todayStr)
      .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
  }, [todayStr, isOpen]);

  const handleMoveAllTomorrow = async () => {
    const ids = openToday.map((t) => t.id);
    if (ids.length === 0) return;
    await bulkMoveTasksToDate(ids, tomorrowStr);
    setFeedback(`${ids.length} görev yarına taşındı.`);
  };

  const handleAddTomorrowPriority = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = tomorrowDraft.trim();
    if (!title) return;
    await addTask({
      title,
      scheduled_date: tomorrowStr,
      priority: 'high',
      estimated_minutes: 30,
    });
    setTomorrowDraft('');
  };

  const handleCompleteShutdown = () => {
    const trimmed = reflection.trim();
    if (trimmed) {
      try {
        const raw = localStorage.getItem('dali_notes_collection');
        const notes: DaliNote[] = raw ? JSON.parse(raw) : [];
        const newNote: DaliNote = {
          id: `note-shutdown-${Date.now()}`,
          title: `${todayStr} Gün Sonu Kapanışı`,
          content: `# Gün Sonu Değerlendirmesi (${todayStr})\n\n- Tamamlanan görev: **${completedToday.length}**\n- Odak süresi: **${todayFocusMinutes} dk**\n\n## Yansıma\n${trimmed}\n`,
          dateStr: todayStr,
          updatedAt: Date.now(),
          tags: ['kapanış', 'günlük'],
          pinned: false,
        };
        persistCollection('dali_notes_collection', [newNote, ...notes]);
      } catch (err) {
        console.error('Kapanış notu kaydedilemedi:', err);
      }
    }
    setFeedback('Gün sonu kapanışı tamamlandı. İyi dinlenmeler!');
    setReflection('');
    setStep(1);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Gün Sonu Kapanış Ritüeli"
      subtitle="Günü zihnen kapat, kalanları güvenle taşı ve yarının ilk adımlarını seç."
      size="lg"
      footer={
        <div className={styles.footerRow}>
          <Button variant="ghost" onClick={onClose}>
            Kapat
          </Button>
          <div className={styles.footerRight}>
            {step > 1 && (
              <Button variant="secondary" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>
                Geri
              </Button>
            )}
            {step < 3 ? (
              <Button variant="primary" onClick={() => setStep((s) => (s + 1) as 2 | 3)}>
                Devam Et <ArrowRight size={14} />
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={<MoonStar size={14} />}
                onClick={handleCompleteShutdown}
              >
                Kapanışı Tamamla
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className={styles.stepBar}>
        <button
          type="button"
          className={`${styles.stepBtn} ${step === 1 ? styles.stepBtnActive : ''}`}
          onClick={() => setStep(1)}
        >
          1. Günün Özeti
        </button>
        <button
          type="button"
          className={`${styles.stepBtn} ${step === 2 ? styles.stepBtnActive : ''}`}
          onClick={() => setStep(2)}
        >
          2. Kalanları Planla ({openToday.length})
        </button>
        <button
          type="button"
          className={`${styles.stepBtn} ${step === 3 ? styles.stepBtnActive : ''}`}
          onClick={() => setStep(3)}
        >
          3. Yarın & Yansıma
        </button>
      </div>

      {step === 1 && (
        <div>
          <div className={styles.summaryGrid}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Tamamlanan</span>
              <span className={styles.statValue}>{completedToday.length}</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Açık Kalan</span>
              <span className={styles.statValue}>{openToday.length}</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Derin Odak</span>
              <span className={styles.statValue}>{todayFocusMinutes} dk</span>
            </div>
          </div>

          <div className={styles.listHeader}>
            <h4>Bugünün Görev Kontrolü</h4>
          </div>

          {todayTasks.length === 0 ? (
            <div className={styles.emptyMsg}>Bugün için kayıtlı görev bulunmuyor.</div>
          ) : (
            <div className={styles.taskList}>
              {todayTasks.map((task) => {
                const isDone = task.status === 'completed';
                return (
                  <div key={task.id} className={styles.taskRow}>
                    <div className={styles.taskRowLeft}>
                      <button
                        type="button"
                        className={`${styles.checkBtn} ${isDone ? styles.checkBtnDone : ''}`}
                        onClick={() => toggleTask(task.id)}
                        aria-label={isDone ? 'Yeniden aç' : 'Tamamla'}
                      >
                        {isDone && <Check size={12} />}
                      </button>
                      <span
                        className={styles.taskTitle}
                        style={{
                          textDecoration: isDone ? 'line-through' : 'none',
                          opacity: isDone ? 0.6 : 1,
                        }}
                      >
                        {task.title}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div>
          <div className={styles.listHeader}>
            <h4>Açık Kalan Görevleri Taşı ({openToday.length})</h4>
            {openToday.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleMoveAllTomorrow}>
                Tümünü Yarına Aktar
              </Button>
            )}
          </div>

          {openToday.length === 0 ? (
            <div className={styles.emptyMsg}>
              Harika! Bugün için açıkta kalan görev kalmadı.
            </div>
          ) : (
            <div className={styles.taskList}>
              {openToday.map((task) => (
                <div key={task.id} className={styles.taskRow}>
                  <div className={styles.taskRowLeft}>
                    <span className={styles.taskTitle}>{task.title}</span>
                  </div>
                  <div className={styles.taskActions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => moveTaskToDate(task.id, tomorrowStr)}
                    >
                      Yarına
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Inbox size={13} />}
                      onClick={() => moveTaskToDate(task.id, null)}
                    >
                      Havuza
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div>
          <div className={styles.listHeader}>
            <h4>Yarının İlk Önceliklerini Belirle ({tomorrowTasks.length})</h4>
          </div>

          <form className={styles.quickForm} onSubmit={handleAddTomorrowPriority}>
            <input
              type="text"
              className={styles.input}
              placeholder="Yarın sabah ilk neye odaklanacaksın?"
              value={tomorrowDraft}
              onChange={(e) => setTomorrowDraft(e.target.value)}
            />
            <Button type="submit" variant="primary" size="sm" icon={<Plus size={14} />}>
              Ekle
            </Button>
          </form>

          {tomorrowTasks.length > 0 && (
            <div className={styles.taskList} style={{ maxHeight: 130 }}>
              {tomorrowTasks.slice(0, 6).map((t) => (
                <div key={t.id} className={styles.taskRow}>
                  <span className={styles.taskTitle}>{t.title}</span>
                </div>
              ))}
            </div>
          )}

          <label className={styles.fieldLabel} htmlFor="shutdown-reflection">
            Kısa Gün Sonu Yansıması (Notlar&rsquo;a kaydedilir)
          </label>
          <textarea
            id="shutdown-reflection"
            className={styles.textarea}
            placeholder="Bugün iyi giden bir şey veya aklında kalan bir not yazabilirsin..."
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
          />
        </div>
      )}
    </Modal>
  );
};
