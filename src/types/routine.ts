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

export type MonthlyWeekOrdinal = 1 | 2 | 3 | 4 | -1; // 1: İlk, 2: İkinci, 3: Üçüncü, 4: Dördüncü, -1: Son
export type MonthlyScheduleMode = 'weekday_of_month' | 'day_of_month';

export const MONTHLY_WEEK_ORDINALS: { value: MonthlyWeekOrdinal; label: string }[] = [
  { value: 1, label: 'İlk' },
  { value: 2, label: 'İkinci' },
  { value: 3, label: 'Üçüncü' },
  { value: 4, label: 'Dördüncü' },
  { value: -1, label: 'Son' },
];

export interface MonthlyRoutineItem {
  id: string;
  title: string;
  scheduleMode?: MonthlyScheduleMode;
  weekOrdinal?: MonthlyWeekOrdinal; // 1..4 veya -1 (Son)
  weekday?: number; // 1 = Pazartesi, ..., 7 = Pazar
  dayOfMonth?: number; // 1..31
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

  if (item.weekOrdinal !== undefined && item.weekday !== undefined) {
    const jsDay = new Date(y, m - 1, d).getDay();
    const targetWeekday = jsDay === 0 ? 7 : jsDay;
    if (targetWeekday !== item.weekday) return false;
    if (item.weekOrdinal === -1) {
      return d + 7 > daysInMonth;
    }
    return Math.ceil(d / 7) === item.weekOrdinal;
  }

  if (item.lastDayOfMonth) {
    return d === daysInMonth;
  }
  if (item.dayOfMonth !== undefined) {
    if (item.dayOfMonth > daysInMonth) {
      return d === daysInMonth;
    }
    return item.dayOfMonth === d;
  }
  return false;
}

export function formatMonthlyScheduleLabel(item: MonthlyRoutineItem): string {
  if (item.weekOrdinal !== undefined && item.weekday !== undefined) {
    const ordLabel =
      MONTHLY_WEEK_ORDINALS.find((o) => o.value === item.weekOrdinal)?.label ?? `${item.weekOrdinal}.`;
    const dayLabel =
      DAYS_OF_WEEK.find((d) => d.dayNumber === item.weekday)?.dayName ?? '';
    return `${ordLabel} ${dayLabel}`.trim();
  }
  if (item.lastDayOfMonth) return 'Ayın Son Günü';
  return `Ayın ${item.dayOfMonth ?? 1}. Günü`;
}

export function getNextMonthlyOccurrence(
  item: MonthlyRoutineItem,
  fromIsoDate: string
): { date: string; daysAway: number } | null {
  const parts = fromIsoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const pad = (n: number) => String(n).padStart(2, '0');

  for (let offset = 0; offset <= 90; offset += 1) {
    const dt = new Date(y, m - 1, d + offset);
    const candidate = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    if (doesMonthlyRoutineMatchDate(item, candidate)) {
      return { date: candidate, daysAway: offset };
    }
  }
  return null;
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
