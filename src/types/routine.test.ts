import { describe, it, expect } from 'vitest';
import {
  DAYS_OF_WEEK,
  DEFAULT_WEEKLY_ROUTINES,
  doesMonthlyRoutineMatchDate,
  formatMonthlyScheduleLabel,
  getNextMonthlyOccurrence,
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
    title: 'Aylık Kontrol',
    weekOrdinal: 1,
    weekday: 6, // Cumartesi
    repeatMonthly: true,
    ...overrides,
  });

  it('her ayın ilk cumartesi ve ikinci pazarı doğru eşleşir', () => {
    // 2026-12: 1 Aralık 2026 Salı -> İlk Cumartesi: 5 Aralık, İkinci Pazar: 13 Aralık
    const firstSat = baseMonthly({ weekOrdinal: 1, weekday: 6 });
    expect(doesMonthlyRoutineMatchDate(firstSat, '2026-12-05')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(firstSat, '2026-12-12')).toBe(false);

    const secondSun = baseMonthly({ weekOrdinal: 2, weekday: 7 });
    expect(doesMonthlyRoutineMatchDate(secondSun, '2026-12-06')).toBe(false);
    expect(doesMonthlyRoutineMatchDate(secondSun, '2026-12-13')).toBe(true);
  });

  it('her ayın ilk perşembesi ve son cuması doğru eşleşir', () => {
    // 2026-12: İlk Perşembe: 3 Aralık; 2026-12-25 Cuma son cuma (25 + 7 = 32 > 31)
    const firstThu = baseMonthly({ weekOrdinal: 1, weekday: 4 });
    expect(doesMonthlyRoutineMatchDate(firstThu, '2026-12-03')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(firstThu, '2026-12-10')).toBe(false);

    const lastFri = baseMonthly({ weekOrdinal: -1, weekday: 5 });
    expect(doesMonthlyRoutineMatchDate(lastFri, '2026-12-18')).toBe(false);
    expect(doesMonthlyRoutineMatchDate(lastFri, '2026-12-25')).toBe(true);
  });

  it('formatMonthlyScheduleLabel Türkçe etiket üretir', () => {
    expect(formatMonthlyScheduleLabel(baseMonthly({ weekOrdinal: 1, weekday: 6 }))).toBe('İlk Cumartesi');
    expect(formatMonthlyScheduleLabel(baseMonthly({ weekOrdinal: 2, weekday: 7 }))).toBe('İkinci Pazar');
    expect(formatMonthlyScheduleLabel(baseMonthly({ weekOrdinal: -1, weekday: 5 }))).toBe('Son Cuma');
  });

  it('eski dayOfMonth ve lastDayOfMonth kayıtlarıyla geriye dönük uyumludur', () => {
    const legacy = { id: 'old1', title: 'Eski', dayOfMonth: 31, repeatMonthly: true };
    expect(doesMonthlyRoutineMatchDate(legacy, '2026-02-28')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(legacy, '2026-04-30')).toBe(true);
    expect(doesMonthlyRoutineMatchDate(legacy, '2026-05-31')).toBe(true);
  });

  it('getNextMonthlyOccurrence hem ayın günü hem hafta sırası için bir sonraki tarihi bulur', () => {
    // 2026-12-02 Çarşamba
    const day8 = { id: 'd8', title: 'Kira', dayOfMonth: 8, repeatMonthly: true };
    expect(getNextMonthlyOccurrence(day8, '2026-12-02')).toEqual({
      date: '2026-12-08',
      daysAway: 6,
    });

    // 2026-12 İlk Cumartesi = 2026-12-05
    const firstSat = baseMonthly({ weekOrdinal: 1, weekday: 6 });
    expect(getNextMonthlyOccurrence(firstSat, '2026-12-02')).toEqual({
      date: '2026-12-05',
      daysAway: 3,
    });

    // Bugün eşleşirse daysAway = 0
    expect(getNextMonthlyOccurrence(firstSat, '2026-12-05')).toEqual({
      date: '2026-12-05',
      daysAway: 0,
    });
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
