import React, { useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  FolderKanban,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { format, parseISO, subDays } from 'date-fns';
import { useTasks } from '../../app/providers/TaskProvider';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localExpenseRepository } from '../../repositories/localExpenseRepository';
import { localIncomeRepository } from '../../repositories/localIncomeRepository';
import { DEFAULT_FINANCE_SETTINGS } from '../../types/finance';
import { CURRENCY_SYMBOLS } from '../../types/client';
import { Habit } from '../../types/habit';
import { calculateTaxSummary, convertToBaseCurrency } from '../../domain/finance/financeService';
import {
  buildContributionHeatmap,
  buildPeakHoursDistribution,
  buildProjectTimeAllocation,
} from '../../domain/insights/insightService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { WeeklyStatsCard } from '../../components/stats/WeeklyStatsCard';
import { ContributionHeatmap } from '../../components/charts/ContributionHeatmap';
import styles from './AnalyticsView.module.css';

export const AnalyticsView: React.FC = () => {
  const { allTasks: tasks, projects, settings, todayStr } = useTasks();

  const focusSessions = useMemo(() => localFocusRepository.getSessions(), [tasks, todayStr]);

  const habits = useMemo<Habit[]>(() => {
    try {
      const raw = localStorage.getItem('dali_habits');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, [todayStr]);

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const overallRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const totalFocusMinutes = focusSessions
    .filter((s) => s.mode === 'focus')
    .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

  const currentStreak = useMemo(() => {
    const completedDates = new Set(
      tasks
        .filter((t) => t.status === 'completed')
        .map((t) => t.completed_at?.slice(0, 10) || t.scheduled_date)
        .filter(Boolean) as string[]
    );

    let streak = 0;
    let checkDate = parseISO(todayStr);

    if (completedDates.has(todayStr)) {
      streak += 1;
      checkDate = subDays(checkDate, 1);
    } else {
      const yesterdayStr = format(subDays(checkDate, 1), 'yyyy-MM-dd');
      if (completedDates.has(yesterdayStr)) {
        checkDate = subDays(checkDate, 1);
      } else {
        return 0;
      }
    }

    while (true) {
      const dStr = format(checkDate, 'yyyy-MM-dd');
      if (completedDates.has(dStr)) {
        streak += 1;
        checkDate = subDays(checkDate, 1);
      } else {
        break;
      }
    }

    return streak;
  }, [tasks, todayStr]);

  const heatmapDays = useMemo(
    () =>
      buildContributionHeatmap({
        tasks,
        focusSessions,
        habits,
        todayStr,
        days: 365,
      }),
    [tasks, focusSessions, habits, todayStr]
  );

  const peakHours = useMemo(
    () => buildPeakHoursDistribution(tasks, focusSessions),
    [tasks, focusSessions]
  );

  const peakWindow = useMemo(() => {
    const sorted = [...peakHours].sort((a, b) => b.score - a.score);
    return sorted[0]?.score > 0 ? sorted[0] : null;
  }, [peakHours]);

  const maxHourScore = useMemo(
    () => peakHours.reduce((m, b) => Math.max(m, b.score), 1),
    [peakHours]
  );

  const projectAllocation = useMemo(
    () => buildProjectTimeAllocation(focusSessions, projects).slice(0, 6),
    [focusSessions, projects]
  );

  const financeSnapshot = useMemo(() => {
    const finSettings = settings.finance_settings || DEFAULT_FINANCE_SETTINGS;
    const baseSym = CURRENCY_SYMBOLS[finSettings.base_currency] || '₺';
    const monthKey = todayStr.slice(0, 7);

    const clients = localClientRepository.getClients();
    const expenses = localExpenseRepository.getExpenses();
    const incomes = localIncomeRepository.getIncomes();

    let grossInBase = 0;
    for (const c of clients) {
      const rec = c.records[monthKey];
      if (!rec) continue;
      const paid = rec.installments.reduce((s, i) => s + i.amount, 0);
      grossInBase += convertToBaseCurrency(paid, c.currency, finSettings);
    }
    for (const inc of incomes) {
      if (inc.received_at.startsWith(monthKey)) {
        grossInBase += convertToBaseCurrency(inc.amount, inc.currency, finSettings);
      }
    }
    let expenseInBase = 0;
    for (const exp of expenses) {
      if (exp.spent_at.startsWith(monthKey)) {
        expenseInBase += convertToBaseCurrency(exp.amount, exp.currency, finSettings);
      }
    }

    const summary = calculateTaxSummary({
      grossIncomeInBase: grossInBase,
      expensesInBase: expenseInBase,
      vatRatePercent: finSettings.default_vat_rate,
      withholdingRatePercent: finSettings.default_withholding_rate,
    });

    return { baseSym, currency: finSettings.base_currency, summary };
  }, [settings.finance_settings, todayStr]);

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="VERİMLİLİK ANALİTİĞİ"
        title="Derin Analitik & İçgörüler"
        subtitle="365 günlük çalışma izin, en verimli saat dilimlerin, proje zaman dağılımı ve aylık finans özeti."
        icon={<BarChart3 size={20} />}
      />

      <div className={styles.metricsGrid}>
        <Card className={styles.metricCard}>
          <span className={styles.metricLabel}>Tamamlanan Görev</span>
          <span className={styles.metricValue}>
            <CheckCircle2 size={20} color="var(--success)" />
            {completedTasks}
          </span>
          <span className={styles.metricSub}>Toplam {totalTasks} görev içinde</span>
        </Card>

        <Card className={styles.metricCard}>
          <span className={styles.metricLabel}>Tamamlama Oranı</span>
          <span className={styles.metricValue}>
            <TrendingUp size={20} color="var(--accent)" />
            %{overallRate}
          </span>
          <span className={styles.metricSub}>Genel plan gerçekleşme ivmesi</span>
        </Card>

        <Card className={styles.metricCard}>
          <span className={styles.metricLabel}>Kesintisiz Seri</span>
          <span className={styles.metricValue}>
            <Flame size={20} color="var(--warning)" />
            {currentStreak} gün
          </span>
          <span className={styles.metricSub}>Günlük tamamlama zinciri</span>
        </Card>

        <Card className={styles.metricCard}>
          <span className={styles.metricLabel}>Toplam Derin Odak</span>
          <span className={styles.metricValue}>
            <Timer size={20} color="var(--accent)" />
            {totalFocusMinutes >= 60
              ? `${Math.floor(totalFocusMinutes / 60)} sa ${totalFocusMinutes % 60} dk`
              : `${totalFocusMinutes} dk`}
          </span>
          <span className={styles.metricSub}>
            {focusSessions.filter((s) => s.mode === 'focus').length} odak oturumu
          </span>
        </Card>
      </div>

      <Card>
        <div className={styles.cardTitleRow}>
          <h2>
            <Calendar size={17} color="var(--accent)" /> 365 Günlük Katkı Haritası
          </h2>
          <span className={styles.cardSub}>
            Görev tamamlama + odak seansı + alışkanlık izleri
          </span>
        </div>
        <ContributionHeatmap days={heatmapDays} />
      </Card>

      <div className={styles.splitGrid}>
        <Card>
          <div className={styles.cardTitleRow}>
            <h2>
              <Clock size={17} color="var(--accent)" /> En Verimli Saatler
            </h2>
            {peakWindow && (
              <Badge tone="accent">Zirve Saat: {peakWindow.label}</Badge>
            )}
          </div>
          <svg
            className={styles.hoursSvg}
            viewBox="0 0 600 175"
            role="img"
            aria-label="Saatlere göre verimlilik dağılımı"
          >
            {peakHours.map((b, idx) => {
              const barW = 16;
              const gap = 8;
              const x = 14 + idx * (barW + gap);
              const maxH = 128;
              const h = b.score > 0 ? Math.max(8, (b.score / maxHourScore) * maxH) : 4;
              const y = 142 - h;
              const isPeak = peakWindow && peakWindow.hour === b.hour;
              return (
                <g key={b.hour}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    className={`${styles.hoursBar} ${isPeak ? styles.hoursBarPeak : ''}`}
                  >
                    <title>
                      {b.label} — {b.focusMinutes} dk odak, {b.completedTasks} tamamlanan görev
                    </title>
                  </rect>
                  {b.hour % 3 === 0 && (
                    <text x={x + barW / 2} y={162} textAnchor="middle" className={styles.hoursAxisText}>
                      {String(b.hour).padStart(2, '0')}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </Card>

        <Card>
          <div className={styles.cardTitleRow}>
            <h2>
              <FolderKanban size={17} color="var(--accent)" /> Proje Zaman Dağılımı
            </h2>
            <span className={styles.cardSub}>Odak seanslarına göre</span>
          </div>
          {projectAllocation.length === 0 ? (
            <div className={styles.emptyBlock}>
              Henüz projeye bağlı odak seansı kaydedilmemiş.
            </div>
          ) : (
            <div className={styles.projectList}>
              {projectAllocation.map((p) => (
                <div key={p.projectId || 'general'} className={styles.projectRow}>
                  <div className={styles.projectRowTop}>
                    <span className={styles.projectNameWrap}>
                      <span
                        className={styles.projectDot}
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p.name}</span>
                    </span>
                    <span className={styles.projectHours}>
                      {p.minutes} dk (%{p.sharePercent})
                    </span>
                  </div>
                  <div className={styles.projectBarTrack}>
                    <div
                      className={styles.projectBarFill}
                      style={{ width: `${p.sharePercent}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className={styles.bottomGrid}>
        <WeeklyStatsCard tasks={tasks} todayStr={todayStr} />

        {settings.enabled_modules?.clients !== false && (
          <Card>
            <div className={styles.cardTitleRow}>
              <h2>
                <Wallet size={17} color="var(--accent)" /> Bu Ay Finans Özeti
              </h2>
              <Badge>{financeSnapshot.currency}</Badge>
            </div>
            <div className={styles.financeSummaryGrid}>
              <div className={styles.financeStat}>
                <span className={styles.financeStatLabel}>Brüt Tahsilat</span>
                <span className={styles.financeStatVal} style={{ color: 'var(--success)' }}>
                  {Math.round(financeSnapshot.summary.grossIncome).toLocaleString('tr-TR')}{' '}
                  {financeSnapshot.baseSym}
                </span>
              </div>
              <div className={styles.financeStat}>
                <span className={styles.financeStatLabel}>Giderler</span>
                <span className={styles.financeStatVal} style={{ color: 'var(--danger)' }}>
                  {Math.round(financeSnapshot.summary.expenses).toLocaleString('tr-TR')}{' '}
                  {financeSnapshot.baseSym}
                </span>
              </div>
              <div className={styles.financeStat}>
                <span className={styles.financeStatLabel}>Vergi + KDV Rezervi</span>
                <span className={styles.financeStatVal}>
                  {Math.round(
                    financeSnapshot.summary.estimatedVatReserve +
                      financeSnapshot.summary.estimatedIncomeTaxReserve
                  ).toLocaleString('tr-TR')}{' '}
                  {financeSnapshot.baseSym}
                </span>
              </div>
              <div className={styles.financeStat}>
                <span className={styles.financeStatLabel}>Net Kalan</span>
                <span className={styles.financeStatVal} style={{ color: 'var(--accent)' }}>
                  {Math.round(financeSnapshot.summary.takeHomeAfterTax).toLocaleString('tr-TR')}{' '}
                  {financeSnapshot.baseSym}
                </span>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
