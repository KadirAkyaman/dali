import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  detectCsvStructure,
  evaluateSpecialDays,
  getAlertSpecialDays,
  importSpecialDaysFromParsedCsv,
  parseFlexibleDate,
} from './specialDayService';
import { SpecialDay } from '../../types/specialDay';

describe('specialDayService', () => {
  it('parses flexible date formats including ISO, Turkish dots, slashes, day-month, and month names', () => {
    expect(parseFlexibleDate('1995-05-14')).toEqual({ date: '1995-05-14', hasYear: true });
    expect(parseFlexibleDate('14.05.1995')).toEqual({ date: '1995-05-14', hasYear: true });
    expect(parseFlexibleDate('29/11/2026')).toEqual({ date: '2026-11-29', hasYear: true });
    expect(parseFlexibleDate('14.05')).toEqual({ date: '2000-05-14', hasYear: false });
    expect(parseFlexibleDate('29 Ekim')).toEqual({ date: '2000-10-29', hasYear: false });
    expect(parseFlexibleDate('14 Mayıs 1998')).toEqual({ date: '1998-05-14', hasYear: true });
    expect(parseFlexibleDate('invalid-date')).toBeNull();
  });

  it('detects delimiters, headers, and maps arbitrary CSV formats cleanly', () => {
    const semicolonCsv = [
      'Ad Soyad;Doğum Tarihi;Tür;Not',
      'Annem;01.12.1968;Doğum Günü;Çiçek almayı unutma',
      'Cumhuriyet Bayramı;29 Ekim;Tatil;Resmi tatil',
    ].join('\n');

    const detected = detectCsvStructure(semicolonCsv);
    expect(detected.delimiter).toBe(';');
    expect(detected.headers).toEqual(['Ad Soyad', 'Doğum Tarihi', 'Tür', 'Not']);
    expect(detected.rows).toHaveLength(2);
    expect(detected.suggestedMapping.titleCol).toBe(0);
    expect(detected.suggestedMapping.dateCol).toBe(1);
    expect(detected.suggestedMapping.categoryCol).toBe(2);
    expect(detected.suggestedMapping.notesCol).toBe(3);

    const imported = importSpecialDaysFromParsedCsv(detected.rows, detected.suggestedMapping);
    expect(imported.valid).toHaveLength(2);
    expect(imported.valid[0].title).toBe('Annem');
    expect(imported.valid[0].date).toBe('1968-12-01');
    expect(imported.valid[0].category).toBe('birthday');
    expect(imported.valid[1].date).toBe('2000-10-29');
    expect(imported.valid[1].category).toBe('holiday');
  });

  it('evaluates countdowns across year boundaries and returns 0-2 day global alert items', () => {
    const items: SpecialDay[] = [
      {
        id: 'sd1',
        title: 'Bugün Kutlama',
        date: '1994-11-29',
        recurring_yearly: true,
        category: 'birthday',
        created_at: '2026-01-01',
      },
      {
        id: 'sd2',
        title: '2 Gün Sonra',
        date: '2020-12-01',
        recurring_yearly: true,
        category: 'anniversary',
        created_at: '2026-01-01',
      },
      {
        id: 'sd3',
        title: 'Uzak Gün',
        date: '2026-12-20',
        recurring_yearly: false,
        category: 'work',
        created_at: '2026-01-01',
      },
    ];

    const evaluated = evaluateSpecialDays(items, '2026-11-29');
    expect(evaluated[0].item.id).toBe('sd1');
    expect(evaluated[0].daysUntil).toBe(0);
    expect(evaluated[0].isToday).toBe(true);

    expect(evaluated[1].item.id).toBe('sd2');
    expect(evaluated[1].daysUntil).toBe(2);
    expect(evaluated[1].isToday).toBe(false);

    const alerts = getAlertSpecialDays(items, '2026-11-29');
    expect(alerts.map((a) => a.item.id)).toEqual(['sd1', 'sd2']);
  });

  it('imports ozel-gunler-2027.csv with zero errors and accurate categories', () => {
    const csvText = readFileSync(resolve(process.cwd(), 'ozel-gunler-2027.csv'), 'utf-8');
    const detected = detectCsvStructure(csvText);

    expect(detected.delimiter).toBe(';');
    expect(detected.hasHeaderRow).toBe(true);
    expect(detected.suggestedMapping.titleCol).toBe(0);
    expect(detected.suggestedMapping.dateCol).toBe(1);
    expect(detected.suggestedMapping.categoryCol).toBe(2);
    expect(detected.suggestedMapping.personCol).toBe(3);
    expect(detected.suggestedMapping.notesCol).toBe(4);

    const imported = importSpecialDaysFromParsedCsv(detected.rows, detected.suggestedMapping);
    expect(imported.errors).toHaveLength(0);
    expect(imported.valid.length).toBeGreaterThanOrEqual(50);

    const ramazan1 = imported.valid.find((d) => d.title === 'Ramazan Bayramı 1. Gün');
    expect(ramazan1?.date).toBe('2027-03-09');
    expect(ramazan1?.category).toBe('holiday');

    const ataturk = imported.valid.find((d) => d.title === "Atatürk'ü Anma Günü");
    expect(ataturk?.date).toBe('2027-11-10');
    expect(ataturk?.category).toBe('memorial');

    const anneler = imported.valid.find((d) => d.title === 'Anneler Günü');
    expect(anneler?.date).toBe('2027-05-09');
    expect(anneler?.category).toBe('other');
  });
});
