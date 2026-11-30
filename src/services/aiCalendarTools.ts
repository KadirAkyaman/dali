import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { evaluateSpecialDays } from '../domain/specialDays/specialDayService';
import { Task } from '../types/task';
import { SpecialDay } from '../types/specialDay';

function readSpecialDays(): SpecialDay[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('dali_special_days') || '[]');
    return Array.isArray(value) ? value as SpecialDay[] : [];
  } catch { return []; }
}

export function buildCalendarAnswer(query: string, tasks: Task[], todayStr: string): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  if (!/(takvim|ajanda|bugün|bugun|yarın|yarin|hafta|özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum|planım|planim)/i.test(normalized)) return null;
  if (/\b(ekle|oluştur|kaydet|taşı|ertele|planla|hatırlat|tamamla|sil)\b/i.test(normalized)) return null;
  const agendaIntent = /(?:takvim|ajanda|günlük akış|gunluk akis|planım|planim|görev|gorev|yapılacak|yapilacak|özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum)/i.test(normalized)
    || /\b(?:bugün|bugun|yarın|yarin)\s+ne\s+yapacağım(?:\?)?\s*$/i.test(normalized);
  if (!agendaIntent) return null;

  const today = parseISO(todayStr);
  if (!isValid(today)) return null;
  let start = today;
  let days = 7;
  const exactDate = normalized.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0];
  if (exactDate && isValid(parseISO(exactDate))) { start = parseISO(exactDate); days = 1; }
  else if (/\b(bugün|bugun)\b/.test(normalized)) days = 1;
  else if (/\b(yarın|yarin)\b/.test(normalized)) { start = addDays(today, 1); days = 1; }
  else if (/\b(özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum)\b/.test(normalized)) days = 30;

  const end = addDays(start, days - 1);
  const startStr = format(start, 'yyyy-MM-dd');
  const endStr = format(end, 'yyyy-MM-dd');
  const scheduled = tasks
    .filter((task) => task.scheduled_date && task.scheduled_date >= startStr && task.scheduled_date <= endStr)
    .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || '') || a.sort_order - b.sort_order);
  const specialDays = evaluateSpecialDays(readSpecialDays(), todayStr)
    .filter((item) => item.nextOccurrence >= startStr && item.nextOccurrence <= endStr);
  const rangeLabel = days === 1
    ? format(start, "d MMMM yyyy", { locale: tr })
    : `${format(start, 'd MMM', { locale: tr })} – ${format(end, 'd MMM yyyy', { locale: tr })}`;

  const lines = [`**Takvim özeti · ${rangeLabel}**`];
  if (scheduled.length) {
    lines.push('', '**Günlük akış ve görevler**');
    for (const task of scheduled.slice(0, 20)) {
      const taskDate = parseISO(task.scheduled_date!);
      const state = task.status === 'completed' ? '✓' : '•';
      lines.push(`- ${state} ${format(taskDate, 'd MMM', { locale: tr })} · ${task.title}${task.priority === 'high' && task.status !== 'completed' ? ' · yüksek öncelik' : ''}`);
    }
    if (scheduled.length > 20) lines.push(`- …ve ${scheduled.length - 20} görev daha`);
  }
  if (specialDays.length) {
    lines.push('', '**Yaklaşan özel günler**');
    for (const item of specialDays.slice(0, 12)) {
      const delta = differenceInCalendarDays(parseISO(item.nextOccurrence), today);
      const when = delta === 0 ? 'bugün' : delta === 1 ? 'yarın' : `${item.displayDateLabel}`;
      lines.push(`- ${when} · ${item.item.title}`);
    }
  }
  if (!scheduled.length && !specialDays.length) lines.push('', 'Bu aralıkta kayıtlı görev veya özel gün bulamadım.');
  lines.push('', '*Dali takviminde kayıtlı görev ve özel günlerden hazırlandı.*');
  return lines.join('\n');
}
