import { describe, it, expect } from 'vitest';
import {
  buildContributionHeatmap,
  buildPeakHoursDistribution,
  buildProjectTimeAllocation,
  buildWeeklyReviewMetrics,
  getProcrastinatedTasks,
} from './insightService';
import { Project } from '../../types/project';
import { Task } from '../../types/task';
import { FocusSession } from '../../types/focus';
import { Habit } from '../../types/habit';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't-' + Math.random().toString(36).slice(2, 7),
    title: 'Görev',
    notes: null,
    status: 'open',
    priority: 'medium',
    scheduled_date: '2026-11-28',
    sort_order: 0,
    rollover_count: 0,
    reminder_at: null,
    recurrence_rule_id: null,
    source_task_id: null,
    project_id: null,
    created_at: '2026-11-01T09:00:00.000Z',
    updated_at: '2026-11-01T09:00:00.000Z',
    completed_at: null,
    ...overrides,
  };
}

describe('insightService', () => {
  it('identifies open tasks with rollover_count >= 3 ordered by highest rollover count', () => {
    const tasks: Task[] = [
      makeTask({ id: 'ok', rollover_count: 2 }),
      makeTask({ id: 'done', rollover_count: 5, status: 'completed' }),
      makeTask({ id: 'p1', rollover_count: 3, title: 'Vergi kontrolü' }),
      makeTask({ id: 'p2', rollover_count: 6, title: 'Sunum revizyonu' }),
    ];

    const result = getProcrastinatedTasks(tasks, 3);
    expect(result.map((t) => t.id)).toEqual(['p2', 'p1']);
  });

  it('computes accurate weekly review metrics across tasks, focus sessions, and habits', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'w1',
        status: 'completed',
        scheduled_date: '2026-11-24',
        completed_at: '2026-11-24T15:00:00.000Z',
      }),
      makeTask({
        id: 'w2',
        status: 'completed',
        scheduled_date: '2026-11-25',
        completed_at: '2026-11-25T16:00:00.000Z',
      }),
      makeTask({
        id: 'w3',
        status: 'open',
        scheduled_date: '2026-11-27',
        rollover_count: 3,
      }),
      makeTask({
        id: 'outside',
        status: 'completed',
        scheduled_date: '2026-11-10',
      }),
    ];

    const sessions: FocusSession[] = [
      {
        id: 'f1',
        task_id: 'w1',
        project_id: 'proj1',
        client_id: null,
        mode: 'focus',
        duration_minutes: 50,
        started_at: '2026-11-24T10:00:00.000Z',
        completed_at: '2026-11-24T10:50:00.000Z',
        billable: false,
        billed_month: null,
      },
      {
        id: 'f2',
        task_id: null,
        project_id: null,
        client_id: null,
        mode: 'short_break',
        duration_minutes: 5,
        started_at: '2026-11-24T10:50:00.000Z',
        completed_at: '2026-11-24T10:55:00.000Z',
        billable: false,
        billed_month: null,
      },
    ];

    const habits: Habit[] = [
      {
        id: 'h1',
        title: 'Koşu',
        icon: 'walk',
        completedDates: ['2026-11-24', '2026-11-26', '2026-11-10'],
        createdDate: '2026-10-01',
      },
    ];

    const metrics = buildWeeklyReviewMetrics({
      tasks,
      focusSessions: sessions,
      habits,
      weekStartStr: '2026-11-23',
      weekEndStr: '2026-11-29',
    });

    expect(metrics.plannedCount).toBe(3);
    expect(metrics.completedCount).toBe(2);
    expect(metrics.completionRate).toBe(67);
    expect(metrics.focusMinutes).toBe(50);
    expect(metrics.habitCheckins).toBe(2);
    expect(metrics.procrastinatedCount).toBe(1);
  });

  it('builds 365-day heatmap, peak productive hours, and project time allocation', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'h1',
        status: 'completed',
        scheduled_date: '2026-11-28',
        completed_at: '2026-11-28T10:15:00',
      }),
    ];

    const sessions: FocusSession[] = [
      {
        id: 'fs1',
        task_id: 'h1',
        project_id: 'p1',
        client_id: null,
        mode: 'focus',
        duration_minutes: 60,
        started_at: '2026-11-28T10:00:00',
        completed_at: '2026-11-28T11:00:00',
        billable: false,
        billed_month: null,
      },
      {
        id: 'fs2',
        task_id: null,
        project_id: null,
        client_id: null,
        mode: 'focus',
        duration_minutes: 30,
        started_at: '2026-11-27T14:00:00',
        completed_at: '2026-11-27T14:30:00',
        billable: false,
        billed_month: null,
      },
    ];

    const projects: Project[] = [
      {
        id: 'p1',
        name: 'Tasarım Sistemi',
        color: '#6366f1',
        area: 'İş',
        created_at: '2026-10-01',
      },
    ];

    const heatmap = buildContributionHeatmap({
      tasks,
      focusSessions: sessions,
      habits: [],
      todayStr: '2026-11-28',
      days: 365,
    });
    expect(heatmap).toHaveLength(365);
    expect(heatmap[heatmap.length - 1].dateStr).toBe('2026-11-28');
    expect(heatmap[heatmap.length - 1].score).toBeGreaterThan(0);

    const hours = buildPeakHoursDistribution(tasks, sessions);
    expect(hours).toHaveLength(24);
    expect(hours[10].focusMinutes).toBe(60);
    expect(hours[10].completedTasks).toBe(1);

    const allocation = buildProjectTimeAllocation(sessions, projects);
    expect(allocation[0].name).toBe('Tasarım Sistemi');
    expect(allocation[0].minutes).toBe(60);
    expect(allocation[0].sharePercent).toBe(67);
  });
});
