import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Search } from 'lucide-react';
import { Task } from '../../types/task';
import { LocalTaskRepository } from '../../repositories/localRepository';
import { formatDisplayDate } from '../../domain/date/dateService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import styles from './CompletedView.module.css';

const taskRepo = new LocalTaskRepository();

export const CompletedView: React.FC = () => {
  const [completedTasks, setCompletedTasks] = useState<Task[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    taskRepo.findAllCompleted().then((tasks) => {
      setCompletedTasks(tasks);
      setLoading(false);
    });
  }, []);

  const filteredTasks = completedTasks.filter((task) =>
    task.title.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  const groupedTasks: Record<string, Task[]> = {};
  filteredTasks.forEach((task) => {
    const key = task.scheduled_date || (task.completed_at ? task.completed_at.slice(0, 10) : 'Bekleme Havuzu');
    if (!groupedTasks[key]) {
      groupedTasks[key] = [];
    }
    groupedTasks[key].push(task);
  });

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Arşiv"
        title="Tamamlananlar"
        subtitle="Tamamladığın işlerin sakin ve düzenli kaydı."
        icon={<CheckCircle2 size={18} />}
        badge={
          completedTasks.length > 0 ? (
            <Badge tone="success">{completedTasks.length} görev</Badge>
          ) : undefined
        }
      />

      {completedTasks.length > 0 && (
        <div className={styles.searchBar}>
          <Search size={15} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Tamamlanan görevlerde ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      )}

      {loading ? (
        <EmptyState icon={<CheckCircle2 size={20} />} title="Tamamlanan görevler yükleniyor..." />
      ) : completedTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={20} />}
          title="Henüz tamamlanan görev yok"
          description="Tamamladığın görevler burada tarih sırasıyla görünecek."
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<Search size={20} />}
          title="Eşleşen görev bulunamadı"
          description="Farklı bir arama terimi deneyebilirsin."
        />
      ) : (
        Object.entries(groupedTasks).map(([dateStr, tasks]) => (
          <div key={dateStr} className={styles.dateGroup}>
            <div className={styles.groupDateHeader}>{formatDisplayDate(dateStr)}</div>
            <div className={styles.completedList}>
              {tasks.map((t) => (
                <div key={t.id} className={styles.completedItem}>
                  <Check size={16} className={styles.checkIcon} strokeWidth={2.5} />
                  <span className={styles.taskTitle}>{t.title}</span>
                  {t.completed_at && (
                    <span className={styles.time}>
                      {new Date(t.completed_at).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
