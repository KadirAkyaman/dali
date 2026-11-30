import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Activity,
  AppWindow,
  Clock,
  Monitor,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import styles from './ActivityTrackerView.module.css';

interface AppUsageEntry {
  app_name: string;
  display_name: string;
  seconds: number;
  last_title: string;
}

interface WindowUsageEntry {
  app_name: string;
  title: string;
  seconds: number;
}

interface DailyActivitySummary {
  date: string;
  total_active_seconds: number;
  apps: AppUsageEntry[];
  windows: WindowUsageEntry[];
  hourly_seconds: number[];
}

function formatDurationHuman(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds < 60) {
    return `${Math.max(0, Math.round(totalSeconds))} sn`;
  }
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (h > 0) {
    return `${h} sa ${m} dk`;
  }
  return `${m} dk`;
}

export const ActivityTrackerView: React.FC = () => {
  const { todayStr, setFeedback } = useTasks();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [summary, setSummary] = useState<DailyActivitySummary | null>(null);
  const [windowSearch, setWindowSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!isTauri()) return;
    setLoading(true);
    try {
      const data = await invoke<DailyActivitySummary>('get_activity_summary', {
        date: selectedDate,
      });
      setSummary(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadSummary();
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    listen('dali://activity-updated', () => {
      if (selectedDate === todayStr) {
        loadSummary();
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [loadSummary, selectedDate, todayStr]);

  const peakHour = useMemo(() => {
    if (!summary?.hourly_seconds?.length) return null;
    let bestIdx = 0;
    let bestVal = 0;
    summary.hourly_seconds.forEach((sec, idx) => {
      if (sec > bestVal) {
        bestVal = sec;
        bestIdx = idx;
      }
    });
    if (bestVal === 0) return null;
    return `${String(bestIdx).padStart(2, '0')}:00 (${formatDurationHuman(bestVal)})`;
  }, [summary?.hourly_seconds]);

  const maxHourSec = useMemo(() => {
    if (!summary?.hourly_seconds?.length) return 1;
    return Math.max(1, ...summary.hourly_seconds);
  }, [summary?.hourly_seconds]);

  const filteredWindows = useMemo(() => {
    if (!summary?.windows) return [];
    const q = windowSearch.trim().toLowerCase();
    if (!q) return summary.windows;
    return summary.windows.filter(
      (w) =>
        w.title.toLowerCase().includes(q) || w.app_name.toLowerCase().includes(q)
    );
  }, [summary?.windows, windowSearch]);

  const handleClearDay = async () => {
    if (!isTauri()) return;
    try {
      await invoke('clear_activity_day', { date: selectedDate });
      setFeedback(`${selectedDate} tarihli süre kaydı temizlendi.`);
      loadSummary();
    } catch {
      // ignore
    }
  };

  return (
    <div className={styles.container}>
      <PageHeader
        title="Süre Günlüğü (Otomatik)"
        subtitle="Zamanlayıcı başlatmana gerek kalmadan aktif olduğun uygulamalar ve tarayıcı sekmeleri tamamen yerel olarak kaydedilir."
        icon={<Activity size={18} />}
        actions={
          <div className={styles.headerControls}>
            <input
              type="date"
              className={styles.dateInput}
              value={selectedDate}
              max={todayStr}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
            {selectedDate !== todayStr && (
              <Button size="sm" variant="secondary" onClick={() => setSelectedDate(todayStr)}>
                Bugün
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw size={13} />}
              onClick={loadSummary}
              disabled={loading}
            >
              Yenile
            </Button>
            {summary && summary.total_active_seconds > 0 && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 size={13} />}
                onClick={handleClearDay}
              >
                Temizle
              </Button>
            )}
          </div>
        }
      />

      <div className={styles.kpiGrid}>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            <Clock size={13} /> Toplam Aktif Ekran Süresi
          </span>
          <strong className={styles.kpiValue}>
            {formatDurationHuman(summary?.total_active_seconds || 0)}
          </strong>
          <span className={styles.kpiSub}>3 dk üzeri boşta kalma otomatik hariç tutulur</span>
        </Card>

        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            <Monitor size={13} /> En Çok Kullanılan
          </span>
          <strong className={styles.kpiValue}>
            {summary?.apps?.[0]?.display_name || '—'}
          </strong>
          <span className={styles.kpiSub}>
            {summary?.apps?.[0]
              ? formatDurationHuman(summary.apps[0].seconds)
              : 'Henüz kayıt yok'}
          </span>
        </Card>

        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            <Activity size={13} /> En Yoğun Saat
          </span>
          <strong className={styles.kpiValue}>{peakHour || '—'}</strong>
          <span className={styles.kpiSub}>
            {summary?.apps?.length ? `${summary.apps.length} farklı uygulama` : 'Veri toplanıyor'}
          </span>
        </Card>
      </div>

      {!summary || summary.total_active_seconds === 0 ? (
        <EmptyState
          icon={<Activity size={20} />}
          title="Bu gün için henüz süre kaydı yok"
          description="Masaüstü uygulamasını kullanırken aktif pencere ve sekme sürelerin arka planda sessizce kaydedilir (ilk veriler 30 saniye içinde görünür)."
        />
      ) : (
        <>
          <Card padding="md" className={styles.hourlyCard}>
            <div className={styles.cardTitleRow}>
              <h3 className={styles.cardTitle}>Saatlik Çalışma Yoğunluğu</h3>
              <span className={styles.cardHint}>00:00 – 23:59</span>
            </div>
            <div className={styles.hourlyBars}>
              {summary.hourly_seconds.map((sec, hour) => {
                const pct = Math.round((sec / maxHourSec) * 100);
                return (
                  <div
                    key={hour}
                    className={styles.hourCol}
                    title={`${String(hour).padStart(2, '0')}:00 · ${formatDurationHuman(sec)}`}
                  >
                    <div className={styles.hourTrack}>
                      <div
                        className={styles.hourFill}
                        style={{ height: `${sec > 0 ? Math.max(6, pct) : 0}%` }}
                      />
                    </div>
                    <span className={styles.hourLabel}>
                      {hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className={styles.splitGrid}>
            <Card padding="md" className={styles.listCard}>
              <div className={styles.cardTitleRow}>
                <h3 className={styles.cardTitle}>Uygulama Dağılımı</h3>
                <span className={styles.cardHint}>{summary.apps.length} uygulama</span>
              </div>
              <div className={styles.appList}>
                {summary.apps.map((app) => {
                  const pct =
                    summary.total_active_seconds > 0
                      ? Math.round((app.seconds / summary.total_active_seconds) * 100)
                      : 0;
                  return (
                    <div key={app.app_name} className={styles.appRow}>
                      <div className={styles.appRowTop}>
                        <span className={styles.appName}>{app.display_name}</span>
                        <span className={styles.appTime}>
                          {formatDurationHuman(app.seconds)} ({pct}%)
                        </span>
                      </div>
                      <div className={styles.appTrack}>
                        <div className={styles.appFill} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card padding="md" className={styles.listCard}>
              <div className={styles.cardTitleRow}>
                <h3 className={styles.cardTitle}>
                  <AppWindow size={14} /> Pencere & Sekme Başlıkları
                </h3>
                <div className={styles.searchWrap}>
                  <Search size={12} className={styles.searchIcon} />
                  <input
                    type="text"
                    className={styles.searchInput}
                    placeholder="Sekme / portal ara..."
                    value={windowSearch}
                    onChange={(e) => setWindowSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.windowList}>
                {filteredWindows.map((win, idx) => (
                  <div key={`${win.app_name}-${idx}`} className={styles.windowRow}>
                    <div className={styles.windowInfo}>
                      <span className={styles.windowTitle} title={win.title}>
                        {win.title}
                      </span>
                      <span className={styles.windowApp}>{win.app_name}</span>
                    </div>
                    <span className={styles.windowTime}>
                      {formatDurationHuman(win.seconds)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
