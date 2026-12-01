import { Subtask, TaskPriority } from './task';

export interface RoutineSubtaskItem {
  id: string;
  title: string;
}

export interface RoutineTaskItem {
  id: string;
  title: string;
  reminder_at?: string | null;
  icon?: string | null;
  priority?: TaskPriority | null;
  repeatWeekly?: boolean; // true: Her hafta tekrar eder (kalıcı şablon), false: Günü gelince aktar ve sil (tek seferlik)
  subtasks?: RoutineSubtaskItem[];
}

export interface MonthlyRoutineItem {
  id: string;
  title: string;
  dayOfMonth: number; // 1..31
  lastDayOfMonth?: boolean; // true ise ayın son gününde (28/29/30/31) tetiklenir
  reminder_at?: string | null;
  icon?: string | null;
  priority?: TaskPriority | null;
  repeatMonthly?: boolean; // true: Her ay tekrar eder (kalıcı şablon), false: Günü gelince aktar ve sil
  subtasks?: RoutineSubtaskItem[];
}

export function buildSubtasksFromRoutine(subtasks?: RoutineSubtaskItem[]): Subtask[] | undefined {
  if (!subtasks || subtasks.length === 0) return undefined;
  const valid = subtasks
    .map((s) => s.title.trim())
    .filter((title) => title.length > 0);
  if (valid.length === 0) return undefined;
  return valid.map((title, idx) => ({
    id: `sub-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    completed: false,
  }));
}

export function doesMonthlyRoutineMatchDate(item: MonthlyRoutineItem, isoDate: string): boolean {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return false;
  const [y, m, d] = parts;
  const daysInMonth = new Date(y, m, 0).getDate();
  if (item.lastDayOfMonth) {
    return d === daysInMonth;
  }
  if (item.dayOfMonth > daysInMonth) {
    return d === daysInMonth;
  }
  return item.dayOfMonth === d;
}

export interface DayRoutine {
  dayNumber: number; // 1 = Pazartesi, ..., 7 = Pazar
  dayName: string;
  tasks: RoutineTaskItem[];
}

export const DAYS_OF_WEEK: { dayNumber: number; dayName: string; shortName: string }[] = [
  { dayNumber: 1, dayName: 'Pazartesi', shortName: 'Pzt' },
  { dayNumber: 2, dayName: 'Salı', shortName: 'Sal' },
  { dayNumber: 3, dayName: 'Çarşamba', shortName: 'Çar' },
  { dayNumber: 4, dayName: 'Perşembe', shortName: 'Per' },
  { dayNumber: 5, dayName: 'Cuma', shortName: 'Cum' },
  { dayNumber: 6, dayName: 'Cumartesi', shortName: 'Cmt' },
  { dayNumber: 7, dayName: 'Pazar', shortName: 'Paz' },
];

export const DEFAULT_WEEKLY_ROUTINES: DayRoutine[] = [
  { dayNumber: 1, dayName: 'Pazartesi', tasks: [] },
  { dayNumber: 2, dayName: 'Salı', tasks: [] },
  { dayNumber: 3, dayName: 'Çarşamba', tasks: [] },
  { dayNumber: 4, dayName: 'Perşembe', tasks: [] },
  { dayNumber: 5, dayName: 'Cuma', tasks: [] },
  { dayNumber: 6, dayName: 'Cumartesi', tasks: [] },
  { dayNumber: 7, dayName: 'Pazar', tasks: [] },
];
