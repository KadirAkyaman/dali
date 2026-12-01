import { invoke, isTauri } from '@tauri-apps/api/core';
import { AiAssistantSettings } from '../types/settings';
import { AiIndexDocument, AiSearchSource } from './aiConversationService';

export interface AiIndexProgress {
  stage: string;
  current: number;
  total: number;
}

function readArray(storageKey: string): Record<string, unknown>[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') as Record<string, unknown>[] : [];
  } catch {
    return [];
  }
}

function field(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function normalizedTimestamp(value?: string | number): string {
  if (value === undefined || value === null || value === '') return '1970-01-01T00:00:00.000Z';
  const timestamp = new Date(value);
  return Number.isFinite(timestamp.getTime())
    ? timestamp.toISOString()
    : '1970-01-01T00:00:00.000Z';
}

function splitForIndex(content: string, maxLength = 2_400, overlap = 240): string[] {
  const normalized = content.trim();
  if (!normalized) return [''];
  if (normalized.length <= maxLength) return [normalized];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + maxLength, normalized.length);
    if (end < normalized.length) {
      const windowStart = start + Math.floor(maxLength * 0.55);
      const candidates = [
        normalized.lastIndexOf('\n\n', end),
        normalized.lastIndexOf('\n', end),
        normalized.lastIndexOf('. ', end),
        normalized.lastIndexOf(' ', end),
      ].filter((position) => position >= windowStart);
      if (candidates.length) end = Math.max(...candidates) + 1;
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    const nextStart = Math.max(start + 1, end - overlap);
    start = nextStart;
    while (start < normalized.length && /\s/.test(normalized[start])) start += 1;
  }
  return chunks.length ? chunks : [''];
}

function doc(scope: string, id: string, title: string, content: string, updatedAt?: string | number): AiIndexDocument[] {
  const safeTitle = (title || 'Başlıksız kayıt').slice(0, 300);
  return splitForIndex(content).map((chunk, chunkIndex) => ({
    id: `${scope}:${id}:chunk:${chunkIndex}`,
    source_type: scope,
    source_id: id,
    chunk_index: chunkIndex,
    title: safeTitle,
    content: chunk,
    updated_at: normalizedTimestamp(updatedAt),
  }));
}

function readOcrCache(storageKey = 'dali_ai_capture_ocr_cache'): Record<string, { stamp: string; text: string }> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function withinIndexRetention(value: string, settings: AiAssistantSettings): boolean {
  const days = settings.index_retention_days ?? 0;
  if (days <= 0) return true;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) && timestamp >= Date.now() - days * 86_400_000;
}

export async function reindexDaliData(
  settings: AiAssistantSettings,
  onProgress: (progress: AiIndexProgress) => void
): Promise<number> {
  const scopes = settings.index_scopes ?? [];
  const embeddingEndpoint = settings.provider === 'ollama' ? settings.endpoint : 'http://localhost:11434';
  const documents: AiIndexDocument[] = [];
  const projects = readArray('dali_projects');
  const clients = readArray('dali_clients');
  const projectById = new Map(projects.map((item) => [field(item, 'id'), field(item, 'name')]));
  const clientById = new Map(clients.map((item) => [field(item, 'id'), field(item, 'name')]));

  if (scopes.includes('tasks')) {
    for (const item of readArray('dali_tasks')) {
      const title = field(item, 'title');
      documents.push(...doc('tasks', field(item, 'id'), title, [
        `Görev: ${title}`,
        `Tarih: ${field(item, 'scheduled_date') || 'Tarihsiz'}`,
        `Durum: ${field(item, 'status')}`,
        `Öncelik: ${field(item, 'priority')}`,
        `Proje: ${projectById.get(field(item, 'project_id')) || ''}`,
        `Açıklama: ${field(item, 'notes')}`,
        `Alt görevler: ${JSON.stringify(item.subtasks || [])}`,
      ].join('\n'), field(item, 'updated_at')));
    }
  }

  if (scopes.includes('projects')) {
    for (const item of projects) {
      const title = field(item, 'name');
      documents.push(...doc('projects', field(item, 'id'), title, [
        `Proje: ${title}`,
        `Alan: ${field(item, 'area')}`,
        `Müşteri: ${clientById.get(field(item, 'client_id')) || ''}`,
        `Açıklama: ${field(item, 'description')}`,
        `Kilometre taşları: ${JSON.stringify(item.milestones || [])}`,
      ].join('\n'), field(item, 'created_at')));
    }
  }

  if (scopes.includes('calendar')) {
    for (const item of readArray('dali_special_days')) {
      const title = field(item, 'title');
      documents.push(...doc('calendar', field(item, 'id'), title, [
        `Özel gün: ${title}`,
        `Tarih: ${field(item, 'date')}`,
        `Kategori: ${field(item, 'category')}`,
        `Kişi/etiket: ${field(item, 'person_or_tag')}`,
        `Not: ${field(item, 'notes')}`,
      ].join('\n'), field(item, 'created_at')));
    }
    for (const item of readArray('dali_recurrence_rules')) {
      const title = field(item, 'title');
      documents.push(...doc('calendar', field(item, 'id'), `Tekrarlanan: ${title}`, [
        `Tekrarlanan görev: ${title}`,
        `Sıklık: ${field(item, 'frequency')}`,
        `Başlangıç: ${field(item, 'start_date')}`,
        `Bitiş: ${field(item, 'end_date')}`,
        `Hatırlatma: ${field(item, 'reminder_at')}`,
      ].join('\n'), field(item, 'created_at')));
    }
  }

  if (scopes.includes('institution_content')) {
    for (const item of readArray('dali_institution_contents')) {
      const id = field(item, 'id');
      const institutionId = field(item, 'institution_id');
      const institutionName = clientById.get(institutionId) || 'Kurum';
      const title = field(item, 'title');
      documents.push(...doc('institution_content', id, `${institutionName} · ${title}`, [
        `Kurum: ${institutionName}`,
        `Tarih: ${field(item, 'date')}`,
        `Başlık: ${title}`,
        `İçerik/prompt:\n${field(item, 'content')}`,
      ].join('\n'), field(item, 'updated_at')));
    }
  }

  if (scopes.includes('notes')) {
    for (const item of readArray('dali_notes_collection')) {
      const title = field(item, 'title');
      documents.push(...doc('notes', field(item, 'id'), title, [
        `Not: ${title}`,
        `Tarih: ${field(item, 'dateStr')}`,
        `Etiketler: ${JSON.stringify(item.tags || [])}`,
        `İçerik:\n${field(item, 'content')}`,
      ].join('\n'), field(item, 'updatedAt')));
    }
  }

  if (scopes.includes('finance')) {
    for (const item of clients) {
      const name = field(item, 'name');
      const records = item.records && typeof item.records === 'object'
        ? Object.entries(item.records as Record<string, Record<string, unknown>>)
        : [];
      const billing = records.map(([period, record]) => {
        const installments = Array.isArray(record.installments)
          ? record.installments.map((payment) => {
            const installment = payment as Record<string, unknown>;
            return `${field(installment, 'paid_date')} ${field(installment, 'amount')} ${field(installment, 'note')}`;
          }).join('; ')
          : '';
        return `${period}: hedef ${field(record, 'target_amount')}, kalan ${field(record, 'remaining_amount')}, durum ${field(record, 'status')}, ödemeler ${installments}, not ${field(record, 'custom_notes')}`;
      }).join('\n');
      documents.push(...doc('finance', field(item, 'id'), `Kurum: ${name}`, [
        `Kurum: ${name}`,
        `Yetkili: ${field(item, 'contact_person')}`,
        `Aylık ücret: ${field(item, 'monthly_retainer')} ${field(item, 'currency')}`,
        `Ücret değişken mi: ${field(item, 'is_variable_fee')}`,
        `Ödeme aralığı: ${field(item, 'billing_start_day')}–${field(item, 'billing_end_day')}`,
        `Durum: ${field(item, 'status')}`,
        `Hizmet/not: ${field(item, 'notes')}`,
        `Aylık kayıtlar:\n${billing}`,
      ].join('\n'), field(item, 'created_at')));
    }
    for (const item of readArray('dali_expenses')) {
      const title = field(item, 'title');
      documents.push(...doc('finance', field(item, 'id'), `Gider: ${title}`, [
        `Gider: ${title}`,
        `Tedarikçi: ${field(item, 'vendor')}`,
        `Tutar: ${field(item, 'amount')} ${field(item, 'currency')}`,
        `Tarih: ${field(item, 'spent_at')}`,
        `Kategori: ${field(item, 'category')}`,
        `Not: ${field(item, 'note')}`,
        `Proje: ${projectById.get(field(item, 'project_id')) || ''}`,
      ].join('\n'), field(item, 'created_at')));
    }
    for (const item of readArray('dali_one_time_incomes')) {
      const title = field(item, 'title');
      documents.push(...doc('finance', field(item, 'id'), `Tek seferlik gelir: ${title}`, [
        `Gelir: ${title}`,
        `Kaynak: ${field(item, 'source')}`,
        `Tutar: ${field(item, 'amount')} ${field(item, 'currency')}`,
        `Tarih: ${field(item, 'received_at')}`,
        `Kategori: ${field(item, 'category')}`,
        `Not: ${field(item, 'note')}`,
      ].join('\n'), field(item, 'created_at')));
    }
    for (const item of readArray('dali_receivables')) {
      const title = field(item, 'description');
      documents.push(...doc('finance', field(item, 'id'), `Alacak: ${title}`, [
        `Alacak: ${title}`,
        `Tutar: ${field(item, 'amount')} ${field(item, 'currency')}`,
        `Vade: ${field(item, 'due_date')}`,
        `Durum: ${field(item, 'status')}`,
        `Tahsil tarihi: ${field(item, 'received_date')}`,
      ].join('\n'), field(item, 'updated_at')));
    }
  }

  if (scopes.includes('activity')) {
    if (isTauri()) {
      try {
        const dates = (await invoke<string[]>('get_activity_dates'))
          .filter((date) => withinIndexRetention(date, settings));
        for (let index = 0; index < dates.length; index += 1) {
          const date = dates[index];
          onProgress({ stage: 'Uygulama kullanım kayıtları taranıyor', current: index + 1, total: dates.length });
          const summary = await invoke<Record<string, unknown>>('get_activity_summary', { date });
          const apps = Array.isArray(summary.apps) ? summary.apps : [];
          const windows = Array.isArray(summary.windows) ? summary.windows : [];
          documents.push(...doc('activity', date, `Uygulama kullanımı · ${date}`, [
            `Tarih: ${date}`,
            `Aktif süre (sn): ${field(summary, 'total_active_seconds')}`,
            `Uygulamalar: ${JSON.stringify(apps)}`,
            `Pencere başlıkları: ${JSON.stringify(windows)}`,
          ].join('\n'), date));
        }
      } catch {
        // Activity collection is optional and may be unavailable outside Windows.
      }
    }
  }

  if (scopes.includes('clipboard') && isTauri()) {
    try {
      const entries = (await invoke<Record<string, unknown>[]>('get_clipboard_history'))
        .filter((item) => withinIndexRetention(field(item, 'created_at'), settings));
      const textEntries = entries.filter((item) => item.kind === 'text' && field(item, 'text').trim());
      for (const item of textEntries) {
        documents.push(...doc('clipboard', field(item, 'id'), `Pano metni · ${field(item, 'created_at')}`, [
          `Kopyalanan metin:\n${field(item, 'text')}`,
        ].join('\n'), field(item, 'created_at')));
      }
      const imageEntries = entries.filter((item) => item.kind === 'image' && field(item, 'image_path'));
      const cache = readOcrCache('dali_ai_clipboard_ocr_cache');
      let cursor = 0;
      const workers = Array.from({ length: Math.min(3, imageEntries.length) }, async () => {
        while (cursor < imageEntries.length) {
          const index = cursor++;
          const item = imageEntries[index];
          const id = field(item, 'id');
          const stamp = field(item, 'created_at');
          let text = cache[id]?.stamp === stamp ? cache[id].text : '';
          if (!text) {
            try {
              const result = await invoke<{ text: string }>('run_windows_ocr', {
                request: { image_path: field(item, 'image_path'), image_base64: null },
              });
              text = result.text || '';
              cache[id] = { stamp, text };
            } catch {
              text = '';
            }
          }
          documents.push(...doc('clipboard', id, `Pano görseli · ${stamp}`, [
            `Kopyalanan görsel: ${field(item, 'width')}×${field(item, 'height')}`,
            `Görseldeki yazı (OCR):\n${text}`,
          ].join('\n'), stamp));
          onProgress({ stage: 'Pano görselleri OCR ile okunuyor', current: index + 1, total: imageEntries.length });
        }
      });
      await Promise.all(workers);
      const currentIds = new Set(imageEntries.map((item) => field(item, 'id')));
      for (const id of Object.keys(cache)) if (!currentIds.has(id)) delete cache[id];
      localStorage.setItem('dali_ai_clipboard_ocr_cache', JSON.stringify(cache));
    } catch {
      // Clipboard access can be disabled or unavailable in browser mode.
    }
  }

  if (scopes.includes('captures') && isTauri()) {
    try {
      const captures = (await invoke<Record<string, unknown>[]>('get_screen_captures'))
        .filter((item) => withinIndexRetention(field(item, 'created_at'), settings));
      const cache = readOcrCache();
      let cursor = 0;
      const workers = Array.from({ length: Math.min(3, captures.length) }, async () => {
        while (cursor < captures.length) {
          const index = cursor;
          cursor += 1;
          const item = captures[index];
          const id = field(item, 'id');
          const stamp = field(item, 'created_at');
          let ocrText = cache[id]?.stamp === stamp ? cache[id].text : '';
          if (!ocrText && field(item, 'image_path')) {
            try {
              const result = await invoke<{ text: string }>('run_windows_ocr', {
                request: { image_path: field(item, 'image_path'), image_base64: null },
              });
              ocrText = result.text || '';
              cache[id] = { stamp, text: ocrText };
            } catch {
              ocrText = '';
            }
          }
          documents.push(...doc('captures', id, field(item, 'title'), [
            `Ekran görüntüsü: ${field(item, 'title')}`,
            `Bölüm: ${field(item, 'section')}`,
            `Not: ${field(item, 'notes')}`,
            `Görseldeki yazı (OCR):\n${ocrText}`,
          ].join('\n'), stamp));
          onProgress({ stage: 'Ekran görüntüleri OCR ile okunuyor', current: Math.min(index + 1, captures.length), total: captures.length });
        }
      });
      await Promise.all(workers);
      const currentIds = new Set(captures.map((item) => field(item, 'id')));
      for (const id of Object.keys(cache)) if (!currentIds.has(id)) delete cache[id];
      localStorage.setItem('dali_ai_capture_ocr_cache', JSON.stringify(cache));
    } catch {
      // Captures are optional if the native index is unavailable.
    }
  }

  if (scopes.includes('habits')) {
    for (const item of readArray('dali_habits')) {
      const title = field(item, 'title');
      documents.push(...doc('habits', field(item, 'id'), `Alışkanlık: ${title}`, [
        `Alışkanlık: ${title}`,
        `Kategori: ${field(item, 'category')}`,
        `Tamamlanan günler: ${JSON.stringify(item.completedDates || [])}`,
      ].join('\n'), field(item, 'createdDate')));
    }
  }

  if (scopes.includes('routines')) {
    for (const item of readArray('dali_weekly_routines')) {
      const tasks = Array.isArray(item.tasks) ? item.tasks : [];
      documents.push(...doc('routines', field(item, 'dayNumber'), `Rutin: ${field(item, 'dayName')}`, [
        `Günlük rutin: ${field(item, 'dayName')}`,
        `Görevler: ${JSON.stringify(tasks)}`,
      ].join('\n')));
    }
  }

  if (scopes.includes('focus')) {
    const taskTitles = new Map(readArray('dali_tasks').map((item) => [field(item, 'id'), field(item, 'title')]));
    for (const item of readArray('dali_focus_session_records')) {
      const id = field(item, 'id');
      documents.push(...doc('focus', id, `Odak oturumu · ${field(item, 'completed_at')}`, [
        `Görev: ${taskTitles.get(field(item, 'task_id')) || ''}`,
        `Proje: ${projectById.get(field(item, 'project_id')) || ''}`,
        `Süre (dk): ${field(item, 'duration_minutes')}`,
        `Başlangıç: ${field(item, 'started_at')}`,
        `Bitiş: ${field(item, 'completed_at')}`,
        `Faturalanabilir: ${field(item, 'billable')}`,
      ].join('\n'), field(item, 'completed_at')));
    }
  }

  onProgress({ stage: `${documents.length} metin parçası yerel anlamsal aramaya hazırlanıyor`, current: 0, total: documents.length });
  return invoke<number>('ai_reindex_documents', {
    endpoint: embeddingEndpoint,
    embeddingModel: settings.embedding_model || 'bge-m3',
    documents,
  });
}

export async function searchDaliKnowledge(
  query: string,
  settings: AiAssistantSettings
): Promise<{ results: AiSearchSource[]; semantic_search: boolean }> {
  if (!isTauri()) return { results: [], semantic_search: false };
  return invoke('ai_search_context', {
    endpoint: settings.provider === 'ollama' ? settings.endpoint : 'http://localhost:11434',
    embeddingModel: settings.embedding_model || 'bge-m3',
    query,
    scopes: [...new Set(settings.index_scopes || [])],
    limit: 7,
  });
}

export interface AiIndexStats {
  document_count: number;
  source_counts: Record<string, number>;
  text_bytes: number;
  embedding_bytes: number;
  stale_embedding_count: number;
  reindex_required_count: number;
}

export async function getAiIndexStats(embeddingModel: string): Promise<AiIndexStats> {
  if (!isTauri()) return { document_count: 0, source_counts: {}, text_bytes: 0, embedding_bytes: 0, stale_embedding_count: 0, reindex_required_count: 0 };
  return invoke('ai_index_stats', { embeddingModel });
}

export async function clearAiSearchIndex(): Promise<number> {
  if (!isTauri()) return 0;
  return invoke('ai_clear_search_index');
}
