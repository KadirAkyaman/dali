import { addDays, differenceInCalendarDays, format, getDay, isValid, parseISO, startOfWeek } from 'date-fns';
import { tr } from 'date-fns/locale';
import { evaluateSpecialDays } from '../domain/specialDays/specialDayService';
import { Task } from '../types/task';
import { SpecialDay } from '../types/specialDay';

interface StoredTaskEvent {
  task_id: string;
  event_type: string;
  from_date: string | null;
  to_date: string | null;
}

function readSpecialDays(): SpecialDay[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('dali_special_days') || '[]');
    return Array.isArray(value) ? value as SpecialDay[] : [];
  } catch { return []; }
}

function readTaskEvents(): StoredTaskEvent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('dali_task_events') || '[]');
    return Array.isArray(value) ? value as StoredTaskEvent[] : [];
  } catch { return []; }
}

export function buildCalendarAnswer(query: string, tasks: Task[], todayStr: string, scopes?: readonly string[]): string | null {
  const normalized = query.toLocaleLowerCase('tr-TR');
  const unfinishedIntent = /(?:yapılmamış|yapilmamis|tamamlanmamış|tamamlanmamis|bitmemiş|bitmemis|kalan görev|bekleyen görev)/i.test(normalized);
  const deferredIntent = /(?:ertelen|gecik|sarkan|yetişmeyen|yapamadığım|kalan görev|bekleyen görev)/i.test(normalized);
  if (!/(takvim|ajanda|bugün|bugun|yarın|yarin|hafta|gün sonra|gun sonra|özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum|planım|planim)/i.test(normalized) && !unfinishedIntent && !deferredIntent) return null;
  if (/\b(ekle|oluştur|kaydet|taşı|ertele|planla|hatırlat|tamamla|sil)\b/i.test(normalized)) return null;
  const agendaIntent = /(?:takvim|ajanda|günlük akış|gunluk akis|planım|planim|görev|gorev|yapılacak|yapilacak|özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum)/i.test(normalized)
    || /\b(?:bugün|bugun|yarın|yarin)\b.{0,36}\b(?:ne|neler|yap|görev|gorev|iş|is|plan|program)\b/i.test(normalized)
    || /\b(?:bu hafta|önümüzdeki hafta|onumuzdeki hafta)\b.{0,24}\b(?:ne|neler|var|plan|görev|gorev|iş|is)\b/i.test(normalized)
    || deferredIntent || unfinishedIntent
    || /\b\d+\s*(?:gün|gun|hafta)\s+sonra\b/i.test(normalized);
  if (!agendaIntent) return null;
  if (scopes !== undefined && !scopes.includes('tasks') && !scopes.includes('calendar')) {
    return 'Günlük planı görebilmem için Ayarlar → AI → Dali kaynakları bölümünden **Görevler ve günlük akış** veya **Takvim, özel günler ve tekrarlar** kaynağını açman gerekiyor.';
  }

  const today = parseISO(todayStr);
  if (!isValid(today)) return null;
  let start = today;
  let days = deferredIntent || unfinishedIntent ? 1 : 7;
  const weekdayNames: Record<string, number> = { pazartesi: 1, salı: 2, sari: 2, çarşamba: 3, carsamba: 3, perşembe: 4, persembe: 4, cuma: 5, cumartesi: 6, pazar: 0 };
  const weekdayMatch = normalized.match(/\b(pazartesi|salı|sari|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)\b/);
  const exactDate = normalized.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0];
  if (exactDate && isValid(parseISO(exactDate))) { start = parseISO(exactDate); days = 1; }
  else if (/\b(\d+)\s*(?:gün|gun)\s+sonra\b/i.test(normalized)) { const amount = Number(normalized.match(/\b(\d+)\s*(?:gün|gun)\s+sonra\b/i)?.[1]); if (amount > 0 && amount <= 365) { start = addDays(today, amount); days = 1; } }
  else if (/\b(\d+)\s*hafta\s+sonra\b/i.test(normalized)) { const amount = Number(normalized.match(/\b(\d+)\s*hafta\s+sonra\b/i)?.[1]); if (amount > 0 && amount <= 52) { start = addDays(today, amount * 7); days = 1; } }
  else if (/\b(?:önümüzdeki|gelecek) hafta\b|\bhaftaya\b/i.test(normalized)) { start = addDays(startOfWeek(today, { weekStartsOn: 1 }), 7); days = 7; }
  else if (/\b(bugün|bugun)\b/.test(normalized)) days = 1;
  else if (/\b(yarın|yarin)\b/.test(normalized)) { start = addDays(today, 1); days = 1; }
  else if (weekdayMatch && !deferredIntent && !unfinishedIntent) {
    const targetDay = weekdayNames[weekdayMatch[1]];
    const currentDay = getDay(today);
    start = addDays(today, (targetDay - currentDay + 7) % 7 || 7);
    if (/\bbu\s+(?:pazartesi|salı|sari|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)\b/i.test(normalized) && targetDay === currentDay) start = today;
    days = 1;
  }
  else if (/\b(özel gün|ozel gun|doğum günü|dogum gunu|yıldönüm|yildonum)\b/.test(normalized)) days = 30;

  const end = addDays(start, days - 1);
  const startStr = format(start, 'yyyy-MM-dd');
  const endStr = format(end, 'yyyy-MM-dd');
  if (deferredIntent && scopes !== undefined && !scopes.includes('tasks')) {
    return 'Ertelenen görevleri kontrol edebilmem için Ayarlar → AI → Dali kaynakları bölümünden **Görevler ve günlük akış** kaynağını açman gerekiyor.';
  }
  const scheduled = (scopes === undefined || scopes.includes('tasks') ? tasks : [])
    .filter((task) => task.scheduled_date && task.scheduled_date >= startStr && task.scheduled_date <= endStr)
    .filter((task) => !unfinishedIntent || task.status !== 'completed')
    .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || '') || a.sort_order - b.sort_order);
  const deferredMoves = deferredIntent && (scopes === undefined || scopes.includes('tasks'))
    ? readTaskEvents().filter((event) =>
      (event.event_type === 'moved' || event.event_type === 'rolled_over')
      && Boolean(event.from_date && event.to_date && event.to_date > event.from_date)
    )
    : [];
  const deferred = tasks
    .filter((task) => task.status !== 'completed' && (
      Boolean(task.scheduled_date && task.scheduled_date < todayStr)
      || (task.rollover_count > 0 && task.scheduled_date === todayStr)
      || deferredMoves.some((event) => event.task_id === task.id && event.to_date === task.scheduled_date)
    ))
    .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || '') || a.sort_order - b.sort_order);
  const displayedScheduled = deferredIntent
    ? scheduled.filter((task) => !deferred.some((item) => item.id === task.id))
    : scheduled;
  const specialDays = (scopes === undefined || scopes.includes('calendar') ? evaluateSpecialDays(readSpecialDays(), todayStr) : [])
    .filter((item) => item.nextOccurrence >= startStr && item.nextOccurrence <= endStr);
  const rangeLabel = days === 1
    ? format(start, "d MMMM yyyy", { locale: tr })
    : `${format(start, 'd MMM', { locale: tr })} – ${format(end, 'd MMM yyyy', { locale: tr })}`;

  const lines = [`**${unfinishedIntent ? 'Tamamlanmamış görevler' : 'Takvim özeti'} · ${rangeLabel}**`];
  if (deferredIntent) {
    lines[0] = `**Ertelenen ve geciken görevler · ${format(today, 'd MMMM yyyy', { locale: tr })}**`;
    if (deferred.length) {
      lines.push('', '**Takip etmen gerekenler**');
      for (const task of deferred.slice(0, 20)) {
        const moveCount = deferredMoves.filter((event) => event.task_id === task.id).length;
        const postponedCount = Math.max(task.rollover_count, moveCount);
        const postponed = postponedCount > 0 ? ` · ${postponedCount} kez ertelendi/taşındı` : '';
        const due = task.scheduled_date && task.scheduled_date < todayStr ? ` · tarihi ${format(parseISO(task.scheduled_date), 'd MMM', { locale: tr })} geçmiş` : '';
        lines.push(`- ${task.title}${due}${postponed}`);
      }
      if (deferred.length > 20) lines.push(`- …ve ${deferred.length - 20} görev daha`);
    } else {
      lines.push('', 'Kayıtlı gecikmiş veya daha önce ertelenmiş açık görev bulamadım.');
    }
  }
  if (displayedScheduled.length) {
    lines.push('', deferredIntent ? '**Seçili tarih aralığındaki diğer görevler**' : unfinishedIntent ? '**Açık görevler**' : '**Günlük akış ve görevler**');
    for (const task of displayedScheduled.slice(0, 20)) {
      const taskDate = parseISO(task.scheduled_date!);
      const state = task.status === 'completed' ? '✓' : '•';
      const postponed = task.rollover_count > 0 ? ` · daha önce ${task.rollover_count} kez ertelendi` : '';
      lines.push(`- ${state} ${format(taskDate, 'd MMM', { locale: tr })} · ${task.title}${task.priority === 'high' && task.status !== 'completed' ? ' · yüksek öncelik' : ''}${postponed}`);
    }
    if (displayedScheduled.length > 20) lines.push(`- …ve ${displayedScheduled.length - 20} görev daha`);
  }
  if (specialDays.length) {
    lines.push('', '**Yaklaşan özel günler**');
    for (const item of specialDays.slice(0, 12)) {
      const delta = differenceInCalendarDays(parseISO(item.nextOccurrence), today);
      const when = delta === 0 ? 'bugün' : delta === 1 ? 'yarın' : `${item.displayDateLabel}`;
      lines.push(`- ${when} · ${item.item.title}`);
    }
  }
  if (scopes !== undefined && !scopes.includes('tasks')) {
    lines.push('', '*Görevler ve günlük akış kaynağı kapalı; görevlerin bu özete eklenmedi.*');
  }
  if (scopes !== undefined && !scopes.includes('calendar')) {
    lines.push('', '*Takvim ve özel günler kaynağı kapalı; özel günler bu özete eklenmedi.*');
  }
  if (!scheduled.length && !specialDays.length && !deferred.length && !deferredIntent) lines.push('', unfinishedIntent ? 'Bu tarihte tamamlanmamış görev görünmüyor.' : 'Bu aralıkta kayıtlı görev veya özel gün bulamadım.');
  lines.push('', '*Dali takviminde kayıtlı görev ve özel günlerden hazırlandı.*');
  return lines.join('\n');
}
