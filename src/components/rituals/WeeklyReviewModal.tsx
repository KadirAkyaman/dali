import React, { useMemo, useState } from 'react';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { AlertTriangle, CalendarPlus, CheckSquare, Inbox, Loader2, Scissors, Sparkles } from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { buildWeeklyReviewMetrics, getProcrastinatedTasks } from '../../domain/insights/insightService';
import { draftWeeklySummaryWithAi } from '../../services/aiAssistantService';
import { persistCollection } from '../../services/storageBridge';
import { Habit } from '../../types/habit';
import { DaliNote } from '../../types/note';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import styles from './WeeklyReviewModal.module.css';

interface WeeklyReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WeeklyReviewModal: React.FC<WeeklyReviewModalProps> = ({ isOpen, onClose }) => {
  const {
    allTasks,
    backlogTasks,
    todayStr,
    settings,
    addTask,
    moveTaskToDate,
    setFeedback,
  } = useTasks();

  const [weeklyNotes, setWeeklyNotes] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);

  const handleAiDraftSummary = async () => {
    setAiDrafting(true);
    try {
      const draft = await draftWeeklySummaryWithAi(
        {
          completedCount: metrics.completedCount,
          plannedCount: metrics.plannedCount,
          focusMinutes: metrics.focusMinutes,
        },
        settings.ai_settings
      );
      if (draft) {
        setWeeklyNotes((prev) => (prev ? `${prev}\n\n${draft}` : draft));
      }
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'AI özet oluşturulamadı.');
    } finally {
      setAiDrafting(false);
    }
  };

  const { weekStartStr, weekEndStr } = useMemo(() => {
    const start = startOfWeek(parseISO(todayStr), {
      weekStartsOn: settings.week_starts_on ?? 1,
    });
    const end = addDays(start, 6);
    return {
      weekStartStr: format(start, 'yyyy-MM-dd'),
      weekEndStr: format(end, 'yyyy-MM-dd'),
    };
  }, [todayStr, settings.week_starts_on]);

  const metrics = useMemo(() => {
    let habits: Habit[] = [];
    try {
      const raw = localStorage.getItem('dali_habits');
      habits = raw ? JSON.parse(raw) : [];
    } catch {
      habits = [];
    }
    const sessions = localFocusRepository.getSessions();
    return buildWeeklyReviewMetrics({
      tasks: allTasks,
      focusSessions: sessions,
      habits,
      weekStartStr,
      weekEndStr,
    });
  }, [allTasks, weekStartStr, weekEndStr, isOpen]);

  const procrastinated = useMemo(
    () => getProcrastinatedTasks(allTasks, 3).slice(0, 6),
    [allTasks]
  );

  const backlogCandidates = useMemo(
    () => backlogTasks.filter((t) => t.status === 'open').slice(0, 5),
    [backlogTasks]
  );

  const handleSplitTask = async (title: string, originalId: string) => {
    await addTask({
      title: `${title} — 15 dk başlangıç adımı`,
      scheduled_date: todayStr,
      estimated_minutes: 15,
      priority: 'high',
    });
    await moveTaskToDate(originalId, null);
    setFeedback('Görev küçültülerek bugüne eklendi ve asıl görev havuza alındı.');
  };

  const handleSaveReviewNote = () => {
    const body = weeklyNotes.trim();
    try {
      const raw = localStorage.getItem('dali_notes_collection');
      const notes: DaliNote[] = raw ? JSON.parse(raw) : [];
      const created: DaliNote = {
        id: `note-weekly-${Date.now()}`,
        title: `Haftalık İnceleme (${weekStartStr} – ${weekEndStr})`,
        content: `# Haftalık İnceleme (${weekStartStr} – ${weekEndStr})\n\n- Tamamlanan Görev: **${metrics.completedCount}/${metrics.plannedCount}** (%${metrics.completionRate})\n- Derin Odak: **${metrics.focusMinutes} dk**\n- Alışkanlık İzi: **${metrics.habitCheckins} işaret**\n\n## Çıkarımlar & Sonraki Hafta\n${body || '_Not eklenmedi._'}\n`,
        dateStr: todayStr,
        updatedAt: Date.now(),
        tags: ['haftalık-inceleme'],
        pinned: false,
      };
      persistCollection('dali_notes_collection', [created, ...notes]);
      setFeedback('Haftalık değerlendirme Notlar sayfasına kaydedildi.');
      setWeeklyNotes('');
      onClose();
    } catch (err) {
      console.error('Haftalık değerlendirme kaydedilemedi:', err);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Haftalık İnceleme & Sıfırlama"
      subtitle={`${weekStartStr} – ${weekEndStr} aralığının verimlilik ve odak özeti`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          <Button variant="primary" icon={<CheckSquare size={14} />} onClick={handleSaveReviewNote}>
            Değerlendirmeyi Notlara Kaydet
          </Button>
        </>
      }
    >
      <div className={styles.metricsRow}>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Tamamlanan</span>
          <span className={styles.metricVal}>
            {metrics.completedCount} / {metrics.plannedCount}
          </span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Başarı Oranı</span>
          <span className={styles.metricVal}>%{metrics.completionRate}</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Odak Süresi</span>
          <span className={styles.metricVal}>{metrics.focusMinutes} dk</span>
        </div>
        <div className={styles.metricBox}>
          <span className={styles.metricLabel}>Alışkanlık İzi</span>
          <span className={styles.metricVal}>{metrics.habitCheckins}</span>
        </div>
      </div>

      {procrastinated.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <h4>
              <AlertTriangle size={15} color="var(--warning)" /> Erteleme Radarı (3+ Kez Devredenler)
            </h4>
          </div>
          <div className={styles.radarCard}>
            {procrastinated.map((t) => (
              <div key={t.id} className={styles.itemRow}>
                <div className={styles.itemMeta}>
                  <Badge tone="warning">{t.rollover_count}x ertelendi</Badge>
                  <span className={styles.itemTitle}>{t.title}</span>
                </div>
                <div className={styles.itemActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Scissors size={12} />}
                    onClick={() => handleSplitTask(t.title, t.id)}
                  >
                    15dk Başla
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Inbox size={12} />}
                    onClick={() => moveTaskToDate(t.id, null)}
                  >
                    Havuza
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <h4>Havuzdan Öne Alınabilecekler ({backlogCandidates.length})</h4>
        </div>
        {backlogCandidates.length === 0 ? (
          <div className={styles.emptyNote}>Bekleme havuzunda açık görev bulunmuyor.</div>
        ) : (
          <div className={styles.backlogGrid}>
            {backlogCandidates.map((t) => (
              <div key={t.id} className={styles.itemRow}>
                <span className={styles.itemTitle}>{t.title}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<CalendarPlus size={12} />}
                  onClick={() => moveTaskToDate(t.id, todayStr)}
                >
                  Bugüne Çek
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.section} style={{ marginBottom: 0 }}>
        <div className={styles.sectionHead}>
          <h4>Bu Haftadan Öğrenilenler & Gelecek Hafta Odağı</h4>
          {settings.ai_settings?.enabled && (
            <Button
              variant="secondary"
              size="sm"
              disabled={aiDrafting}
              icon={aiDrafting ? <Loader2 size={12} /> : <Sparkles size={12} />}
              onClick={handleAiDraftSummary}
            >
              {aiDrafting ? 'Taslak yazılıyor...' : 'AI Özet Taslağı'}
            </Button>
          )}
        </div>
        <textarea
          className={styles.textarea}
          placeholder="Bu hafta en verimli saatlerin ne zamandı? Önümüzdeki hafta tek bir öncelik seçsen ne olurdu?"
          value={weeklyNotes}
          onChange={(e) => setWeeklyNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
