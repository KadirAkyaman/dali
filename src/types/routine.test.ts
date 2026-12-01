import { describe, it, expect } from 'vitest';
import {
  DAYS_OF_WEEK,
  DEFAULT_WEEKLY_ROUTINES,
  doesMonthlyRoutineMatchDate,
  buildSubtasksFromRoutine,
  type MonthlyRoutineItem,
} from './routine';

describe('Weekly Routines Module', () => {
  it('haftanın 7 gününü doğru sırada içerir', () => {
    expect(DAYS_OF_WEEK).toHaveLength(7);
    expect(DAYS_OF_WEEK[0].dayName).toBe('Pazartesi');
    expect(DAYS_OF_WEEK[6].dayName).toBe('Pazar');
  });

  it('varsayılan rutin yapısı 7 günü kapsar', () => {
    expect(DEFAULT_WEEKLY_ROUTINES).toHaveLength(7);
    expect(DEFAULT_WEEKLY_ROUTINES.map((d) => d.dayNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('Monthly Routines & Subtasks Helpers', () => {
  const baseMonthly = (overrides: Partial<MonthlyRoutineItem> = {}): MonthlyRoutineItem => ({
    id: 'm1',
    title: 'Fatura Ödeme',
    dayOfMonth: 15,
    repeatMonthly: true,
    ...overrides,
  });

  it('belirli bir ay gününde eşleşir', () => {
    const item = baseMonthly({ dayOfMonth: 15 });
    expect(doesMonthlyRoutineMatchDate(item, '2026-04-15')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(item, '2026-04-14')).toBe(false);
  });

  it('lastDayOfMonth seçiliyken yalnızca ayın son gününde eşleşir', () => {
    const item = baseMonthly({ dayOfMonth: 1, lastDayOfMonth: true });
    expect(doesMonthlyRoutineMatchDate(item, '2026-02-28')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(item, '2024-02-29')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(item, '2024-02-28')).toBe(false);
    expect(doesMonthlyRoutineMatchDate(item, '2026-04-30')).toBe(true);
  });

  it('31. gün kısa aylarda ayın son gününe denk gelir', () => {
    const item = baseMonthly({ dayOfMonth: 31 });
    expect(doesMonthlyRoutineMatchDate(item, '2026-02-28')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(item, '2026-04-30')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(item, '2026-05-30')).toBe(false);
    expect(doesMonthlyRoutineMatchDate(item, '2026-05-31')).toBe(true);
  });

  it('buildSubtasksFromRoutine alt görevleri completed: false ile dönüştürür', () => {
    expect(buildSubtasksFromRoutine(undefined)).toBeUndefined();
    expect(buildSubtasksFromRoutine([])).toBeUndefined();

    const subtasks = buildSubtasksFromRoutine([
      { id: 's1', title: '  Elektrik faturası  ' },
      { id: 's2', title: '' },
      { id: 's3', title: 'Su faturası' },
    ]);

    expect(subtasks).toHaveLength(2);
    expect(subtasks?.[0]).toMatchObject({ title: 'Elektrik faturası', completed: false });
    expect(subtasks?.[1]).toMatchObject({ title: 'Su faturası', completed: false });
    expect(subtasks?.[0].id).toBeTruthy();
  });
});
