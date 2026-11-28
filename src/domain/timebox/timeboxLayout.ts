import { Task } from '../../types/task';

export interface TimeboxBlock {
  task: Task;
  startMinutes: number;
  durationMinutes: number;
  topPercent: number;
  heightPercent: number;
  lane: number;
  laneCount: number;
}

export function parseTimeToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const clean = hhmm.includes('T') ? hhmm.substring(11, 16) : hhmm;
  const [hStr, mStr] = clean.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function snapMinutesToQuarterHour(totalMinutes: number): number {
  return Math.round(totalMinutes / 15) * 15;
}

export function buildTimeboxLayouts(
  tasks: Task[],
  dayStartMinutes: number = 7 * 60,
  dayEndMinutes: number = 23 * 60
): { positioned: TimeboxBlock[]; unscheduled: Task[] } {
  const unscheduled: Task[] = [];
  const rawEntries: { task: Task; startMinutes: number; durationMinutes: number }[] = [];

  for (const task of tasks) {
    const startMin = parseTimeToMinutes(task.reminder_at);
    if (startMin === null || startMin < dayStartMinutes || startMin >= dayEndMinutes) {
      unscheduled.push(task);
      continue;
    }
    const rawDuration = task.estimated_minutes && task.estimated_minutes > 0 ? task.estimated_minutes : 45;
    const durationMinutes = Math.max(15, Math.min(dayEndMinutes - startMin, rawDuration));
    rawEntries.push({ task, startMinutes: startMin, durationMinutes });
  }

  rawEntries.sort((a, b) => a.startMinutes - b.startMinutes || b.durationMinutes - a.durationMinutes);

  // Connected component grouping for overlapping intervals
  const totalRange = Math.max(60, dayEndMinutes - dayStartMinutes);
  const positioned: TimeboxBlock[] = [];

  let groupStart = 0;
  while (groupStart < rawEntries.length) {
    let groupEnd = groupStart;
    let maxEnd = rawEntries[groupStart].startMinutes + rawEntries[groupStart].durationMinutes;

    while (groupEnd + 1 < rawEntries.length && rawEntries[groupEnd + 1].startMinutes < maxEnd) {
      groupEnd += 1;
      const nextEnd = rawEntries[groupEnd].startMinutes + rawEntries[groupEnd].durationMinutes;
      if (nextEnd > maxEnd) maxEnd = nextEnd;
    }

    const group = rawEntries.slice(groupStart, groupEnd + 1);
    const laneEnds: number[] = [];
    const assigned: { entry: typeof rawEntries[number]; lane: number }[] = [];

    for (const entry of group) {
      let laneIndex = laneEnds.findIndex((endMin) => endMin <= entry.startMinutes);
      if (laneIndex === -1) {
        laneIndex = laneEnds.length;
        laneEnds.push(entry.startMinutes + entry.durationMinutes);
      } else {
        laneEnds[laneIndex] = entry.startMinutes + entry.durationMinutes;
      }
      assigned.push({ entry, lane: laneIndex });
    }

    const laneCount = Math.max(1, laneEnds.length);
    for (const { entry, lane } of assigned) {
      const topPercent = ((entry.startMinutes - dayStartMinutes) / totalRange) * 100;
      const heightPercent = (entry.durationMinutes / totalRange) * 100;
      positioned.push({
        task: entry.task,
        startMinutes: entry.startMinutes,
        durationMinutes: entry.durationMinutes,
        topPercent,
        heightPercent,
        lane,
        laneCount,
      });
    }

    groupStart = groupEnd + 1;
  }

  return { positioned, unscheduled };
}
