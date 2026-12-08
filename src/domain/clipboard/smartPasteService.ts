export interface ExtractedAmount {
  raw: string;
  value: number;
  currency: 'TRY' | 'USD' | 'EUR' | 'GBP';
  formatted: string;
}

export interface DetectedTable {
  rows: string[][];
  colCount: number;
  rowCount: number;
  delimiter: '\t' | '|' | ';';
  hasHeader: boolean;
  asBulletList: string;
  asCsv: string;
  asExcelCsv: string;
  asMarkdown: string;
}

export interface SmartPasteAnalysis {
  cleanedText: string;
  needsCleaning: boolean;
  cleaningReasons: string[];
  table: DetectedTable | null;
  urls: string[];
  phones: string[];
  emails: string[];
  ibans: string[];
  amounts: ExtractedAmount[];
  amountTotals: { currency: 'TRY' | 'USD' | 'EUR' | 'GBP'; total: number; formatted: string }[];
  hasSmartActions: boolean;
}

const HTML_ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&ndash;': '-',
  '&mdash;': '-',
  '&hellip;': '...',
};

export function cleanPlainText(raw: string): { text: string; changed: boolean; reasons: string[] } {
  if (!raw) return { text: '', changed: false, reasons: [] };

  let out = raw;
  const reasons: string[] = [];

  // 1. Normalize line endings
  out = out.replace(/\r\n?/g, '\n');

  // 2. Strip zero-width & BOM invisible characters
  const strippedInvisible = out.replace(/[\u200B-\u200D\uFEFF\u00AD\u2060]/g, '');
  if (strippedInvisible !== out) {
    reasons.push('gizli karakterler temizlendi');
    out = strippedInvisible;
  }

  // 3. Strip HTML tags & decode HTML entities if present
  if (/<\/?[a-z][\s\S]*?>/i.test(out) || /&(?:nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|hellip);/i.test(out)) {
    const htmlCleaned = out
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|hellip);/gi, (m) => HTML_ENTITY_MAP[m.toLowerCase()] ?? m);
    if (htmlCleaned !== out) {
      reasons.push('HTML biçimlendirmesi kaldırıldı');
      out = htmlCleaned;
    }
  }

  // 4. Normalize smart quotes, non-breaking spaces, and fancy dashes
  const normalizedPunct = out
    .replace(/\u00A0/g, ' ')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-');
  if (normalizedPunct !== out) {
    reasons.push('tırnak ve boşluklar düzeltildi');
    out = normalizedPunct;
  }

  // 5. Collapse messy repeated spaces/tabs on non-tabular lines & trim line edges
  const isTabular = out.split('\n').filter((l) => l.includes('\t')).length >= 2;
  const lines = out.split('\n').map((line) => {
    if (isTabular) return line.trimEnd();
    return line.replace(/[ \t]{2,}/g, ' ').trim();
  });

  // 6. Unwrap broken mid-sentence PDF/Word line breaks (non-tabular, non-list prose)
  const mergedLines: string[] = [];
  let unwrappedBrokenLines = false;
  if (!isTabular) {
    for (let i = 0; i < lines.length; i += 1) {
      const curr = lines[i];
      const prev = mergedLines[mergedLines.length - 1];
      const isListOrHeading = /^([-*•►▪]|\d+[.)]|#|\|)/.test(curr);
      const prevEndsSentence = prev ? /[.!?:;…]$/.test(prev) : true;
      const prevIsListOrHeading = prev ? /^([-*•►▪]|\d+[.)]|#|\|)/.test(prev) : false;

      if (
        prev &&
        curr &&
        !prevEndsSentence &&
        !isListOrHeading &&
        !prevIsListOrHeading &&
        prev.length >= 36 &&
        /^[a-zçğıöşü]/i.test(curr)
      ) {
        mergedLines[mergedLines.length - 1] = `${prev} ${curr}`;
        unwrappedBrokenLines = true;
      } else {
        mergedLines.push(curr);
      }
    }
  } else {
    mergedLines.push(...lines);
  }
  if (unwrappedBrokenLines) {
    reasons.push('kırık satırlar birleştirildi');
  }

  // 7. Collapse 3+ consecutive blank lines into max 1 empty line
  const collapsed = mergedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (collapsed !== raw.replace(/\r\n?/g, '\n') && reasons.length === 0) {
    reasons.push('fazla boşluklar temizlendi');
  }

  const changed = collapsed !== raw.replace(/\r\n?/g, '\n');
  return { text: collapsed, changed, reasons };
}

function escapeCsvCell(cell: string, delimiter: ',' | ';'): string {
  const clean = cell.replace(/\r?\n/g, ' ').trim();
  if (clean.includes('"') || clean.includes(delimiter) || clean.includes('\n')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function parseTabularRows(raw: string): { rows: string[][]; delimiter: '\t' | '|' | ';' } | null {
  const nonEmptyLines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (nonEmptyLines.length < 2) return null;

  // 1. Tab-separated (Excel / Google Sheets / HTML tables)
  const tabCounts = nonEmptyLines.map((l) => l.split('\t').length);
  const tabLines = tabCounts.filter((c) => c >= 2).length;
  if (tabLines >= 2 && tabLines / nonEmptyLines.length >= 0.7) {
    const rows = nonEmptyLines.map((l) => l.split('\t').map((c) => c.trim()));
    return { rows, delimiter: '\t' };
  }

  // 2. Pipe-separated (Markdown / SQL tables)
  const pipeLines = nonEmptyLines.filter((l) => l.includes('|') && l.split('|').length >= 3);
  if (pipeLines.length >= 2 && pipeLines.length / nonEmptyLines.length >= 0.7) {
    const rows = pipeLines
      .filter((l) => !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(l))
      .map((l) =>
        l
          .replace(/^\s*\|/, '')
          .replace(/\|\s*$/, '')
          .split('|')
          .map((c) => c.trim())
      )
      .filter((r) => r.length >= 2);
    if (rows.length >= 2) {
      return { rows, delimiter: '|' };
    }
  }

  // 3. Semicolon-separated consistent rows (Turkish CSV / Excel export)
  const semiCounts = nonEmptyLines.map((l) => l.split(';').length);
  const firstSemi = semiCounts[0];
  if (firstSemi >= 2 && semiCounts.every((c) => c === firstSemi)) {
    const rows = nonEmptyLines.map((l) => l.split(';').map((c) => c.trim()));
    return { rows, delimiter: ';' };
  }

  return null;
}

function looksLikeHeaderRow(rows: string[][]): boolean {
  if (rows.length < 2) return false;
  const first = rows[0];
  const rest = rows.slice(1);
  const firstNumericCount = first.filter((c) => /^[\d.,₺$€%\s+-]+$/.test(c) && /\d/.test(c)).length;
  const restHasNumbers = rest.some((r) => r.some((c) => /\d/.test(c)));
  return firstNumericCount === 0 && (restHasNumbers || rows.length >= 3);
}

export function detectTable(raw: string): DetectedTable | null {
  const parsed = parseTabularRows(raw);
  if (!parsed) return null;

  const colCount = Math.max(...parsed.rows.map((r) => r.length));
  if (colCount < 2 || parsed.rows.length < 2) return null;

  const normalizedRows = parsed.rows.map((r) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return padded;
  });

  const hasHeader = looksLikeHeaderRow(normalizedRows);
  const header = normalizedRows[0];
  const body = hasHeader ? normalizedRows.slice(1) : normalizedRows;

  const asBulletList = body
    .map((row) => {
      if (hasHeader) {
        const pairs = row
          .map((val, idx) => (val ? `${header[idx] || `Alan ${idx + 1}`}: ${val}` : ''))
          .filter(Boolean);
        return `- ${pairs.join(' · ')}`;
      }
      return `- ${row.filter(Boolean).join(' — ')}`;
    })
    .join('\n');

  const asCsv = normalizedRows.map((r) => r.map((c) => escapeCsvCell(c, ',')).join(',')).join('\n');
  const asExcelCsv = normalizedRows.map((r) => r.map((c) => escapeCsvCell(c, ';')).join(';')).join('\n');

  const mdHeader = `| ${header.map((c) => c || ' ').join(' | ')} |`;
  const mdSep = `| ${header.map(() => '---').join(' | ')} |`;
  const mdBody = (hasHeader ? body : normalizedRows.slice(1))
    .map((r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`)
    .join('\n');
  const asMarkdown = [mdHeader, mdSep, mdBody].filter(Boolean).join('\n');

  return {
    rows: normalizedRows,
    colCount,
    rowCount: normalizedRows.length,
    delimiter: parsed.delimiter,
    hasHeader,
    asBulletList,
    asCsv,
    asExcelCsv,
    asMarkdown,
  };
}

function parseLocaleAmount(numStr: string): number {
  const clean = numStr.replace(/\s+/g, '');
  if (!clean) return NaN;
  const hasComma = clean.includes(',');
  const hasDot = clean.includes('.');

  if (hasDot && hasComma) {
    // 1.250,50 (TR/EU) vs 1,250.50 (US)
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      return Number(clean.replace(/\./g, '').replace(',', '.'));
    }
    return Number(clean.replace(/,/g, ''));
  }

  if (hasComma) {
    const parts = clean.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      return Number(`${parts[0]}.${parts[1]}`);
    }
    return Number(clean.replace(/,/g, ''));
  }

  if (hasDot) {
    const parts = clean.split('.');
    // e.g. 25.000 or 1.250.000 -> thousands separator
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      return Number(clean.replace(/\./g, ''));
    }
    return Number(clean);
  }

  return Number(clean);
}

function formatAmount(value: number, currency: 'TRY' | 'USD' | 'EUR' | 'GBP'): string {
  const symbol = currency === 'TRY' ? '₺' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  const formattedNum = value.toLocaleString('tr-TR', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return currency === 'TRY' ? `${formattedNum} ${symbol}` : `${symbol}${formattedNum}`;
}

function normalizeCurrency(token: string): 'TRY' | 'USD' | 'EUR' | 'GBP' {
  const upper = token.trim().toUpperCase();
  if (upper === '$' || upper === 'USD') return 'USD';
  if (upper === '€' || upper === 'EUR') return 'EUR';
  if (upper === '£' || upper === 'GBP') return 'GBP';
  return 'TRY';
}

export function extractEntities(raw: string): {
  urls: string[];
  phones: string[];
  emails: string[];
  ibans: string[];
  amounts: ExtractedAmount[];
  amountTotals: { currency: 'TRY' | 'USD' | 'EUR' | 'GBP'; total: number; formatted: string }[];
} {
  if (!raw) {
    return { urls: [], phones: [], emails: [], ibans: [], amounts: [], amountTotals: [] };
  }

  // URLs
  const urlMatches = raw.match(/(?:https?:\/\/|www\.)[^\s<>"'`)\]]+/gi) || [];
  const urls = Array.from(
    new Set(
      urlMatches
        .map((u) => u.replace(/[.,;:!?]+$/, ''))
        .map((u) => (u.toLowerCase().startsWith('www.') ? `https://${u}` : u))
    )
  );

  // Emails
  const emailMatches = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const emails = Array.from(new Set(emailMatches.map((e) => e.toLowerCase())));

  // Turkish IBANs (TR + 24 digits, optional spaces)
  const ibanMatches = raw.match(/\bTR(?:\s?\d){24}\b/gi) || [];
  const ibans = Array.from(
    new Set(
      ibanMatches.map((i) => {
        const compact = i.replace(/\s+/g, '').toUpperCase();
        return compact.replace(/(.{4})/g, '$1 ').trim();
      })
    )
  );

  // Phones (TR mobile, landline, 444/0850, or +international) — avoid matching IBAN digits
  const withoutIbans = raw.replace(/\bTR(?:\s?\d){24}\b/gi, ' ');
  const phoneRegex =
    /(?:(?:\+90|0090|0)\s*\(?[2-9]\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b|\b444[\s.-]*\d[\s.-]*\d{3}\b|\+[1-9]\d{1,2}[\s.-]*\(?\d{2,4}\)?[\s.-]*\d{3,4}[\s.-]*\d{3,4}\b)/g;
  const phoneMatches = withoutIbans.match(phoneRegex) || [];
  const phones = Array.from(
    new Set(
      phoneMatches
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.replace(/\D/g, '').length >= 7)
    )
  );

  // Monetary Amounts (prefix symbol or suffix currency)
  const amountRegex =
    /(?:(?<prefix>[₺$€£])\s*(?<numA>\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(?<numB>\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?<suffix>TL|TRY|₺|USD|EUR|GBP|\$|€|£)\b)/gi;

  const amounts: ExtractedAmount[] = [];
  let match: RegExpExecArray | null;
  while ((match = amountRegex.exec(raw)) !== null) {
    const groups = match.groups || {};
    const numRaw = groups.numA || groups.numB || '';
    const currToken = groups.prefix || groups.suffix || 'TRY';
    const value = parseLocaleAmount(numRaw);
    if (!Number.isFinite(value) || value <= 0) continue;
    const currency = normalizeCurrency(currToken);
    amounts.push({
      raw: match[0].trim(),
      value,
      currency,
      formatted: formatAmount(value, currency),
    });
  }

  const totalByCurr = new Map<'TRY' | 'USD' | 'EUR' | 'GBP', number>();
  for (const amt of amounts) {
    totalByCurr.set(amt.currency, (totalByCurr.get(amt.currency) || 0) + amt.value);
  }
  const amountTotals = Array.from(totalByCurr.entries()).map(([currency, total]) => ({
    currency,
    total,
    formatted: formatAmount(total, currency),
  }));

  return { urls, phones, emails, ibans, amounts, amountTotals };
}

export function analyzeClipboardText(raw: string): SmartPasteAnalysis {
  const cleaned = cleanPlainText(raw);
  const table = detectTable(raw);
  const entities = extractEntities(raw);

  const hasSmartActions =
    cleaned.changed ||
    table !== null ||
    entities.urls.length > 0 ||
    entities.phones.length > 0 ||
    entities.emails.length > 0 ||
    entities.ibans.length > 0 ||
    entities.amounts.length > 0;

  return {
    cleanedText: cleaned.text,
    needsCleaning: cleaned.changed,
    cleaningReasons: cleaned.reasons,
    table,
    ...entities,
    hasSmartActions,
  };
}
