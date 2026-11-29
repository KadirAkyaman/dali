import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  SPECIAL_DAY_CATEGORIES,
  SpecialDay,
  SpecialDayCategory,
} from '../../types/specialDay';

export interface ParsedDateResult {
  date: string; // 'YYYY-MM-DD'
  hasYear: boolean;
}

export interface CsvColumnMapping {
  titleCol: number;
  dateCol: number;
  categoryCol: number | null;
  personCol: number | null;
  notesCol: number | null;
  recurringDefault: boolean;
}

export interface DetectedCsvResult {
  delimiter: ',' | ';' | '\t';
  headers: string[];
  rows: string[][];
  hasHeaderRow: boolean;
  suggestedMapping: CsvColumnMapping;
}

export interface EvaluatedSpecialDay {
  item: SpecialDay;
  daysUntil: number;
  isToday: boolean;
  isWithinAlertWindow: boolean; // 0..2 days
  nextOccurrence: string; // 'YYYY-MM-DD'
  displayDateLabel: string;
  yearsCount: number | null;
}

const MONTH_NAME_MAP: Record<string, number> = {
  ocak: 1,
  oca: 1,
  january: 1,
  jan: 1,
  şubat: 2,
  subat: 2,
  şub: 2,
  sub: 2,
  february: 2,
  feb: 2,
  mart: 3,
  mar: 3,
  march: 3,
  nisan: 4,
  nis: 4,
  april: 4,
  apr: 4,
  mayıs: 5,
  mayis: 5,
  may: 5,
  haziran: 6,
  haz: 6,
  june: 6,
  jun: 6,
  temmuz: 7,
  tem: 7,
  july: 7,
  jul: 7,
  ağustos: 8,
  agustos: 8,
  ağu: 8,
  agu: 8,
  august: 8,
  aug: 8,
  eylül: 9,
  eylul: 9,
  eyl: 9,
  september: 9,
  sep: 9,
  sept: 9,
  ekim: 10,
  eki: 10,
  october: 10,
  oct: 10,
  kasım: 11,
  kasim: 11,
  kas: 11,
  november: 11,
  nov: 11,
  aralık: 12,
  aralik: 12,
  ara: 12,
  december: 12,
  dec: 12,
};

function buildSafeDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dt = parseISO(iso);
  if (!isValid(dt)) return null;
  if (dt.getFullYear() !== year || dt.getMonth() + 1 !== month || dt.getDate() !== day) {
    return null;
  }
  return iso;
}

export function parseFlexibleDate(rawInput: string): ParsedDateResult | null {
  const raw = rawInput.trim().replace(/^["']|["']$/g, '').trim();
  if (!raw) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD (also handles ISO timestamp prefix)
  const isoMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    const date = buildSafeDate(y, m, d);
    return date ? { date, hasYear: y !== 2000 } : null;
  }

  // 2. DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    let y = parseInt(dmyMatch[3], 10);
    if (y < 100) y += y >= 50 ? 1900 : 2000;
    const date = buildSafeDate(y, m, d);
    return date ? { date, hasYear: true } : null;
  }

  // 3. DD.MM or DD/MM (without year)
  const dmMatch = raw.match(/^(\d{1,2})[./-](\d{1,2})$/);
  if (dmMatch) {
    const d = parseInt(dmMatch[1], 10);
    const m = parseInt(dmMatch[2], 10);
    const date = buildSafeDate(2000, m, d);
    return date ? { date, hasYear: false } : null;
  }

  // 4. "29 Ekim", "14 Mayıs 1998", "May 14, 1995"
  const normalized = raw.toLocaleLowerCase('tr-TR').replace(/,/g, ' ');
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    // Pattern A: "<day> <monthName> [<year>]"
    const dayFirst = parseInt(tokens[0], 10);
    const monthFromSecond = MONTH_NAME_MAP[tokens[1]];
    if (!Number.isNaN(dayFirst) && monthFromSecond) {
      const year = tokens[2] && /^\d{4}$/.test(tokens[2]) ? parseInt(tokens[2], 10) : 2000;
      const hasYear = Boolean(tokens[2] && /^\d{4}$/.test(tokens[2]));
      const date = buildSafeDate(year, monthFromSecond, dayFirst);
      return date ? { date, hasYear } : null;
    }

    // Pattern B: "<monthName> <day> [<year>]"
    const monthFromFirst = MONTH_NAME_MAP[tokens[0]];
    const daySecond = parseInt(tokens[1], 10);
    if (monthFromFirst && !Number.isNaN(daySecond)) {
      const year = tokens[2] && /^\d{4}$/.test(tokens[2]) ? parseInt(tokens[2], 10) : 2000;
      const hasYear = Boolean(tokens[2] && /^\d{4}$/.test(tokens[2]));
      const date = buildSafeDate(year, monthFromFirst, daySecond);
      return date ? { date, hasYear } : null;
    }
  }

  return null;
}

export function normalizeSpecialDayCategory(raw?: string | null): SpecialDayCategory {
  const val = (raw || '').toLocaleLowerCase('tr-TR').trim();
  if (!val) return 'other';
  if (val.includes('doğum') || val.includes('dogum') || val.includes('birth')) return 'birthday';
  if (val.includes('yıldön') || val.includes('yildon') || val.includes('evlilik') || val.includes('anniv')) return 'anniversary';
  if (val.includes('tatil') || val.includes('bayram') || val.includes('resmi') || val.includes('holiday')) return 'holiday';
  if (val.includes('anma') || val.includes('memorial')) return 'memorial';
  if (val.includes('iş') || val.includes('is') || val.includes('work') || val.includes('lansman') || val.includes('toplantı')) return 'work';
  return 'other';
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(lines: string[]): ',' | ';' | '\t' {
  const sample = lines.slice(0, 5).join('\n');
  const counts: Record<',' | ';' | '\t', number> = {
    ';': (sample.match(/;/g) || []).length,
    ',': (sample.match(/,/g) || []).length,
    '\t': (sample.match(/\t/g) || []).length,
  };
  if (counts[';'] >= counts[','] && counts[';'] >= counts['\t'] && counts[';'] > 0) return ';';
  if (counts['\t'] >= counts[','] && counts['\t'] > 0) return '\t';
  return ',';
}

export function detectCsvStructure(rawCsvText: string): DetectedCsvResult {
  const cleanText = (rawCsvText || '').replace(/^\uFEFF/, '').trim();
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      delimiter: ',',
      headers: [],
      rows: [],
      hasHeaderRow: false,
      suggestedMapping: {
        titleCol: 0,
        dateCol: 1,
        categoryCol: null,
        personCol: null,
        notesCol: null,
        recurringDefault: true,
      },
    };
  }

  const delimiter = detectDelimiter(lines);
  const parsed = lines.map((line) => parseCsvLine(line, delimiter));
  const colCount = parsed.reduce((max, row) => Math.max(max, row.length), 0);

  const firstRow = parsed[0] || [];
  const firstRowHasDate = firstRow.some((cell) => parseFlexibleDate(cell) !== null);
  const headerKeywords = /(ad|isim|başlık|baslik|etkinlik|title|name|tarih|date|gün|gun|doğum|dogum|kategori|category|tür|tur|not|note|kişi|kisi)/i;
  const firstRowLooksLikeHeader = !firstRowHasDate && firstRow.some((c) => headerKeywords.test(c));

  const hasHeaderRow = firstRowLooksLikeHeader || (parsed.length > 1 && !firstRowHasDate);
  const headers = hasHeaderRow
    ? Array.from({ length: colCount }, (_, i) => firstRow[i] || `Sütun ${i + 1}`)
    : Array.from({ length: colCount }, (_, i) => `Sütun ${i + 1}`);
  const rows = hasHeaderRow ? parsed.slice(1) : parsed;

  // Infer columns by header names first, then by sample data
  let titleCol = 0;
  let dateCol = colCount > 1 ? 1 : 0;
  let categoryCol: number | null = null;
  let personCol: number | null = null;
  let notesCol: number | null = null;

  if (hasHeaderRow) {
    headers.forEach((h, idx) => {
      const lower = h.toLocaleLowerCase('tr-TR');
      if (/(tarih|date|gün|gun|birthday|doğum)/i.test(lower) && !/(ad|isim|name)/i.test(lower)) {
        dateCol = idx;
      } else if (/(başlık|baslik|etkinlik|ad|isim|title|name|event)/i.test(lower)) {
        titleCol = idx;
      } else if (/(kategori|category|tür|tur|type)/i.test(lower)) {
        categoryCol = idx;
      } else if (/(kişi|kisi|person|etiket|tag)/i.test(lower)) {
        personCol = idx;
      } else if (/(not|note|açıklama|aciklama|detay)/i.test(lower)) {
        notesCol = idx;
      }
    });
  } else if (rows.length > 0) {
    for (let c = 0; c < colCount; c += 1) {
      const hits = rows.slice(0, 5).filter((r) => parseFlexibleDate(r[c] || '') !== null).length;
      if (hits > 0) {
        dateCol = c;
        titleCol = c === 0 && colCount > 1 ? 1 : 0;
        break;
      }
    }
  }

  if (titleCol === dateCol && colCount > 1) {
    titleCol = dateCol === 0 ? 1 : 0;
  }

  return {
    delimiter,
    headers,
    rows,
    hasHeaderRow,
    suggestedMapping: {
      titleCol,
      dateCol,
      categoryCol,
      personCol,
      notesCol,
      recurringDefault: true,
    },
  };
}

export function importSpecialDaysFromParsedCsv(
  rows: string[][],
  mapping: CsvColumnMapping
): {
  valid: Array<Omit<SpecialDay, 'id' | 'created_at'>>;
  errors: Array<{ rowNumber: number; rawTitle: string; rawDate: string; reason: string }>;
} {
  const valid: Array<Omit<SpecialDay, 'id' | 'created_at'>> = [];
  const errors: Array<{ rowNumber: number; rawTitle: string; rawDate: string; reason: string }> = [];

  rows.forEach((row, idx) => {
    const rawTitle = (row[mapping.titleCol] || '').trim();
    const rawDate = (row[mapping.dateCol] || '').trim();
    const rawCat = mapping.categoryCol !== null ? row[mapping.categoryCol] : '';
    const rawPerson = mapping.personCol !== null ? row[mapping.personCol] : '';
    const rawNotes = mapping.notesCol !== null ? row[mapping.notesCol] : '';

    if (!rawTitle && !rawDate) return;
    if (!rawTitle) {
      errors.push({ rowNumber: idx + 1, rawTitle: '', rawDate, reason: 'Başlık boş' });
      return;
    }

    const parsedDate = parseFlexibleDate(rawDate);
    if (!parsedDate) {
      errors.push({
        rowNumber: idx + 1,
        rawTitle,
        rawDate,
        reason: 'Tarih formatı tanınamadı',
      });
      return;
    }

    const category = normalizeSpecialDayCategory(rawCat || rawTitle);
    valid.push({
      title: rawTitle,
      date: parsedDate.date,
      recurring_yearly: parsedDate.hasYear ? mapping.recurringDefault : true,
      category,
      person_or_tag: rawPerson?.trim() || null,
      notes: rawNotes?.trim() || null,
      color: SPECIAL_DAY_CATEGORIES[category].color,
    });
  });

  return { valid, errors };
}

export function evaluateSpecialDays(
  items: SpecialDay[],
  todayStr: string
): EvaluatedSpecialDay[] {
  const todayDate = parseISO(todayStr);
  const currentYear = todayDate.getFullYear();

  return items
    .map((item) => {
      const parsedOrigin = parseISO(item.date);
      if (!isValid(parsedOrigin)) {
        return null;
      }

      const origYear = parsedOrigin.getFullYear();
      const origMonth = parsedOrigin.getMonth() + 1;
      const origDay = parsedOrigin.getDate();

      let nextOccurrence = item.date;
      if (item.recurring_yearly) {
        const safeDay = origMonth === 2 && origDay === 29 ? 28 : origDay;
        const candidateThisYear =
          buildSafeDate(currentYear, origMonth, origDay) ||
          buildSafeDate(currentYear, origMonth, safeDay)!;
        const diffThisYear = differenceInCalendarDays(parseISO(candidateThisYear), todayDate);

        if (diffThisYear >= 0) {
          nextOccurrence = candidateThisYear;
        } else {
          const nextYear = currentYear + 1;
          nextOccurrence =
            buildSafeDate(nextYear, origMonth, origDay) ||
            buildSafeDate(nextYear, origMonth, safeDay)!;
        }
      }

      const daysUntil = differenceInCalendarDays(parseISO(nextOccurrence), todayDate);
      const nextYearNum = parseISO(nextOccurrence).getFullYear();
      const yearsCount =
        item.recurring_yearly && origYear !== 2000 && nextYearNum > origYear
          ? nextYearNum - origYear
          : null;

      return {
        item,
        daysUntil,
        isToday: daysUntil === 0,
        isWithinAlertWindow: daysUntil >= 0 && daysUntil <= 2,
        nextOccurrence,
        displayDateLabel: format(parseISO(nextOccurrence), 'd MMMM', { locale: tr }),
        yearsCount,
      };
    })
    .filter((x): x is EvaluatedSpecialDay => x !== null)
    .sort((a, b) => {
      const aUpcoming = a.daysUntil >= 0;
      const bUpcoming = b.daysUntil >= 0;
      if (aUpcoming && !bUpcoming) return -1;
      if (!aUpcoming && bUpcoming) return 1;
      if (aUpcoming && bUpcoming) return a.daysUntil - b.daysUntil;
      return b.daysUntil - a.daysUntil;
    });
}

export function getAlertSpecialDays(items: SpecialDay[], todayStr: string): EvaluatedSpecialDay[] {
  return evaluateSpecialDays(items, todayStr).filter((e) => e.isWithinAlertWindow);
}

export function exportSpecialDaysToCsv(items: SpecialDay[]): string {
  const escapeCell = (val: string) => {
    const clean = (val || '').replace(/"/g, '""');
    return /[;,"\n]/.test(clean) ? `"${clean}"` : clean;
  };
  const header = ['Başlık', 'Tarih', 'Kategori', 'Kişi/Etiket', 'Yıllık Tekrar', 'Not'].join(';');
  const lines = items.map((d) =>
    [
      escapeCell(d.title),
      escapeCell(d.date),
      escapeCell(SPECIAL_DAY_CATEGORIES[d.category]?.label || 'Diğer'),
      escapeCell(d.person_or_tag || ''),
      d.recurring_yearly ? 'Evet' : 'Hayır',
      escapeCell(d.notes || ''),
    ].join(';')
  );
  return `\uFEFF${[header, ...lines].join('\n')}`;
}
