import { addDays, format, parseISO, subDays } from 'date-fns';
import { Task } from '../../types/task';
import { FocusSession } from '../../types/focus';
import { Habit } from '../../types/habit';
import { Project } from '../../types/project';

export interface WeeklyReviewMetrics {
  plannedCount: number;
  completedCount: number;
  openCount: number;
  completionRate: number;
  focusMinutes: number;
  habitCheckins: number;
  procrastinatedCount: number;
}

export function getProcrastinatedTasks(tasks: Task[], threshold: number = 3): Task[] {
  return tasks
    .filter(
      (t) =>
        t.status === 'open' &&
        (t.rollover_count || 0) >= threshold
    )
    .sort((a, b) => (b.rollover_count || 0) - (a.rollover_count || 0));
}

export function buildWeeklyReviewMetrics(input: {
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  weekStartStr: string;
  weekEndStr: string;
}): WeeklyReviewMetrics {
  const { tasks, focusSessions, habits, weekStartStr, weekEndStr } = input;
  const inRange = (dateStr: string | null | undefined): boolean =>
    Boolean(dateStr && dateStr >= weekStartStr && dateStr <= weekEndStr);

  const weekTasks = tasks.filter(
    (t) => inRange(t.scheduled_date) || inRange(t.completed_at?.slice(0, 10))
  );

  const completedCount = weekTasks.filter((t) => t.status === 'completed').length;
  const plannedCount = weekTasks.length;
  const openCount = plannedCount - completedCount;
  const completionRate =
    plannedCount > 0 ? Math.round((completedCount / plannedCount) * 100) : 0;

  const focusMinutes = focusSessions
    .filter((s) => s.mode === 'focus' && inRange(s.started_at?.slice(0, 10)))
    .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

  const habitCheckins = habits.reduce((sum, h) => {
    const count = (h.completedDates || []).filter((d) => inRange(d)).length;
    return sum + count;
  }, 0);

  const procrastinatedCount = getProcrastinatedTasks(
    tasks.filter((t) => t.status === 'open'),
    3
  ).length;

  return {
    plannedCount,
    completedCount,
    openCount,
    completionRate,
    focusMinutes,
    habitCheckins,
    procrastinatedCount,
  };
}

export interface HeatmapDayCell {
  dateStr: string;
  completedTasks: number;
  focusMinutes: number;
  habitCheckins: number;
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function buildContributionHeatmap(input: {
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  todayStr: string;
  days?: number;
}): HeatmapDayCell[] {
  const { tasks, focusSessions, habits, todayStr, days = 365 } = input;
  const completedByDate: Record<string, number> = {};
  const focusByDate: Record<string, number> = {};
  const habitsByDate: Record<string, number> = {};

  for (const t of tasks) {
    if (t.status !== 'completed') continue;
    const d = t.completed_at?.slice(0, 10) || t.scheduled_date;
    if (d) completedByDate[d] = (completedByDate[d] || 0) + 1;
  }

  for (const s of focusSessions) {
    if (s.mode !== 'focus') continue;
    const d = s.started_at?.slice(0, 10);
    if (d) focusByDate[d] = (focusByDate[d] || 0) + (s.duration_minutes || 0);
  }

  for (const h of habits) {
    for (const d of h.completedDates || []) {
      habitsByDate[d] = (habitsByDate[d] || 0) + 1;
    }
  }

  const endDate = parseISO(todayStr);
  const startDate = subDays(endDate, days - 1);
  const result: HeatmapDayCell[] = [];

  for (let i = 0; i < days; i += 1) {
    const dStr = format(addDays(startDate, i), 'yyyy-MM-dd');
    const cCount = completedByDate[dStr] || 0;
    const fMins = focusByDate[dStr] || 0;
    const hCount = habitsByDate[dStr] || 0;
    const score = cCount + hCount + Math.floor(fMins / 25);

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (score >= 8) level = 4;
    else if (score >= 5) level = 3;
    else if (score >= 3) level = 2;
    else if (score >= 1) level = 1;

    result.push({
      dateStr: dStr,
      completedTasks: cCount,
      focusMinutes: fMins,
      habitCheckins: hCount,
      score,
      level,
    });
  }

  return result;
}

export interface HourlyActivityBucket {
  hour: number;
  label: string;
  focusMinutes: number;
  completedTasks: number;
  score: number;
}

export function buildPeakHoursDistribution(
  tasks: Task[],
  focusSessions: FocusSession[]
): HourlyActivityBucket[] {
  const buckets: HourlyActivityBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    focusMinutes: 0,
    completedTasks: 0,
    score: 0,
  }));

  for (const s of focusSessions) {
    if (s.mode !== 'focus' || !s.started_at) continue;
    const dt = new Date(s.started_at);
    const h = Number.isNaN(dt.getTime()) ? null : dt.getHours();
    if (h != null && h >= 0 && h < 24) {
      buckets[h].focusMinutes += s.duration_minutes || 0;
    }
  }

  for (const t of tasks) {
    if (t.status !== 'completed') continue;
    let h: number | null = null;
    if (t.completed_at) {
      const dt = new Date(t.completed_at);
      if (!Number.isNaN(dt.getTime())) h = dt.getHours();
    } else if (t.reminder_at) {
      const parsed = parseInt(t.reminder_at.split(':')[0], 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < 24) h = parsed;
    }
    if (h != null) buckets[h].completedTasks += 1;
  }

  for (const b of buckets) {
    b.score = Math.round(b.focusMinutes / 15) + b.completedTasks * 2;
  }

  return buckets;
}

export interface ProjectTimeSlice {
  projectId: string | null;
  name: string;
  color: string;
  minutes: number;
  sharePercent: number;
}

export function buildProjectTimeAllocation(
  focusSessions: FocusSession[],
  projects: Project[]
): ProjectTimeSlice[] {
  const projectsById = new Map(projects.map((p) => [p.id, p]));
  const map = new Map<string, { projectId: string | null; name: string; color: string; minutes: number }>();
  let totalMinutes = 0;

  for (const s of focusSessions) {
    if (s.mode !== 'focus') continue;
    const mins = s.duration_minutes || 0;
    if (mins <= 0) continue;
    totalMinutes += mins;

    const proj = s.project_id ? projectsById.get(s.project_id) : undefined;
    const key = proj ? proj.id : '__general__';
    const existing = map.get(key) || {
      projectId: proj ? proj.id : null,
      name: proj ? proj.name : 'Genel Odak (Projesiz)',
      color: proj ? proj.color : 'var(--text-tertiary)',
      minutes: 0,
    };
    existing.minutes += mins;
    map.set(key, existing);
  }

  return Array.from(map.values())
    .sort((a, b) => b.minutes - a.minutes)
    .map((entry) => ({
      ...entry,
      sharePercent: totalMinutes > 0 ? Math.round((entry.minutes / totalMinutes) * 100) : 0,
    }));
}
