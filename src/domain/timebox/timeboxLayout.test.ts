import { describe, it, expect } from 'vitest';
import { Task } from '../../types/task';
import {
  buildTimeboxLayouts,
  minutesToTimeString,
  parseTimeToMinutes,
  snapMinutesToQuarterHour,
} from './timeboxLayout';

const makeTask = (id: string, reminderAt: string, estimatedMinutes?: number): Task => ({
  id,
  title: `Task ${id}`,
  notes: null,
  scheduled_date: '2026-11-28',
  status: 'open',
  sort_order: 0,
  created_at: '2026-11-28T08:00:00Z',
  updated_at: '2026-11-28T08:00:00Z',
  completed_at: null,
  source_task_id: null,
  rollover_count: 0,
  reminder_at: reminderAt,
  estimated_minutes: estimatedMinutes ?? null,
  recurrence_rule_id: null,
});

describe('timeboxLayout', () => {
  it('parses, formats and snaps minutes to 15m increments', () => {
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(minutesToTimeString(570)).toBe('09:30');
    expect(snapMinutesToQuarterHour(578)).toBe(585);
    expect(snapMinutesToQuarterHour(572)).toBe(570);
  });

  it('assigns parallel lanes when timeblocks overlap without shifting non-overlapping blocks', () => {
    const t1 = makeTask('1', '09:00', 60); // 09:00 - 10:00
    const t2 = makeTask('2', '09:30', 60); // 09:30 - 10:30 (overlaps t1)
    const t3 = makeTask('3', '11:00', 45); // 11:00 - 11:45 (standalone)

    const { positioned, unscheduled } = buildTimeboxLayouts([t1, t2, t3], 7 * 60, 23 * 60);
    expect(unscheduled).toHaveLength(0);
    expect(positioned).toHaveLength(3);

    const b1 = positioned.find((p) => p.task.id === '1')!;
    const b2 = positioned.find((p) => p.task.id === '2')!;
    const b3 = positioned.find((p) => p.task.id === '3')!;

    expect(b1.laneCount).toBe(2);
    expect(b2.laneCount).toBe(2);
    expect(b1.lane).not.toBe(b2.lane);
    expect(b3.lane).toBe(0);
    expect(b3.laneCount).toBe(1);
    expect(b3.durationMinutes).toBe(45);
  });
});
