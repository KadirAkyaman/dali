import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { AiAssistantSettings } from '../types/settings';
import { RecurrenceFrequency } from '../types/recurrence';

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaRuntimeStatus {
  available: boolean;
  model_installed: boolean;
  embedding_model_installed: boolean;
  models: string[];
  error: string | null;
}

export interface AiTaskProposal {
  title: string;
  scheduled_date: string;
  notes: string;
  project_id: string | null;
  priority: 'low' | 'medium' | 'high' | null;
  reminder_at: string | null;
  remind_before_minutes: number | null;
  recurrence_frequency?: RecurrenceFrequency | null;
  recurrence_interval?: number;
  recurrence_weekdays?: number[];
  recurrence_month_day?: number | null;
  recurrence_end_date?: string | null;
}

export interface AiRescheduleProposal {
  task_id: string;
  scheduled_date: string;
}

export interface AiProjectProposal {
  name: string;
  area: 'İş' | 'Kişisel' | 'Müşteri' | 'Eğitim' | 'Diğer';
  description: string;
  tasks: Array<{ title: string; scheduled_date: string; subtasks: string[] }>;
}

export interface AiFinanceProposal {
  kind: 'income' | 'expense' | 'receivable' | 'client_payment';
  title: string;
  amount: number;
  currency: 'TRY' | 'USD' | 'EUR' | 'GBP';
  date: string;
  category: string;
  note: string;
  client_id?: string | null;
  period?: string;
}

export async function extractFinanceProposalWithAi(request: string, today: string, settings: AiAssistantSettings, context: AiChatMessage[] = [], clients: Array<{ id: string; name: string; currency?: string }> = []): Promise<AiFinanceProposal | null> {
  const raw = await chatWithAi([
    { role: 'system', content: `Finans kaydı için taslak çıkar. Hiçbir şeyi kaydetme. Yalnızca JSON: {"action":"create_finance_record"|"none","kind":"income"|"expense"|"receivable"|"client_payment","title":"","amount":0,"currency":"TRY","date":"YYYY-MM-DD","period":"YYYY-MM","client_id":null,"category":"other","note":""}. Bugün ${today}. Miktar kesin değilse veya istekte gerçekten kayıt oluşturma yoksa none. Bir kurumdan gelen mevcut aylık hizmet ödemesini kaydetme isteğinde client_payment seç ve sadece verilen müşteri listesindeki tam ID'yi kullan; hangi fatura ayına ait olduğu belirtilmemişse ${today.slice(0, 7)}. Bağımsız bir alacak için receivable seç. Alacakta date vade, gelirde alınma, giderde harcama günüdür. Tarih söylenmediyse ${today}. Para birimi belirtilmediyse TRY. Başlık kısa olsun. Gelir kategorileri: freelance,sale,refund,other. Gider: software,advertising,operations,equipment,other. Müşteriler: ${JSON.stringify(clients)}.` },
    ...context.slice(-6), { role: 'user', content: request },
  ], quickModelSettings(settings));
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const amount = Number(parsed.amount);
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    const date = typeof parsed.date === 'string' ? parsed.date : '';
    const kind = parsed.kind;
    const currencies = ['TRY', 'USD', 'EUR', 'GBP'];
    if (parsed.action !== 'create_finance_record' || !['income', 'expense', 'receivable', 'client_payment'].includes(String(kind)) || title.length < 2 || title.length > 120 || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000 || !currencies.includes(String(parsed.currency)) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const parsedDate = new Date(`${date}T12:00:00`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return null;
    const period = typeof parsed.period === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(parsed.period) ? parsed.period : today.slice(0, 7);
    const clientId = typeof parsed.client_id === 'string' && clients.some((client) => client.id === parsed.client_id) ? parsed.client_id : null;
    if (kind === 'client_payment' && !clientId) return null;
    const selectedClient = clients.find((client) => client.id === clientId);
    if (kind === 'client_payment' && selectedClient?.currency && selectedClient.currency !== parsed.currency) return null;
    const categories = kind === 'income' ? ['freelance','sale','refund','other'] : ['software','advertising','operations','equipment','other'];
    const category = categories.includes(String(parsed.category)) ? String(parsed.category) : 'other';
    return { kind: kind as AiFinanceProposal['kind'], title, amount: Math.round(amount * 100) / 100, currency: parsed.currency as AiFinanceProposal['currency'], date, category, note: typeof parsed.note === 'string' ? parsed.note.slice(0, 1000) : '', client_id: clientId, period };
  } catch { return null; }
}

export async function extractProjectProposalWithAi(request: string, today: string, settings: AiAssistantSettings, context: AiChatMessage[] = []): Promise<AiProjectProposal | null> {
  const raw = await chatWithAi([
    { role: 'system', content: `Kullanıcının açıkça istediği yeni proje taslağını çıkar. Hiçbir şeyi kaydetme. Yalnızca JSON: {"action":"create_project"|"none","name":"","area":"İş","description":"","tasks":[{"title":"","scheduled_date":"YYYY-MM-DD","subtasks":[""]}]}. Bugün ${today}. Başka tarih söylenmediyse bugünü kullan. Görevler sadece kullanıcı açıkça istediyse ekle. Alt görevleri kullanıcı belirttiyse yaz; görev başlığı alt görev ilişkisini açıkça söylüyorsa alt görevleri ilgili ana görevde tut. Belirsiz istekte none. En fazla 8 görev ve her görevde 12 alt görev.` },
    ...context.slice(-6), { role: 'user', content: request },
  ], quickModelSettings(settings));
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    if (parsed.action !== 'create_project' || name.length < 2 || name.length > 100) return null;
    const areas = ['İş', 'Kişisel', 'Müşteri', 'Eğitim', 'Diğer'] as const;
    const area = areas.includes(parsed.area as typeof areas[number]) ? parsed.area as typeof areas[number] : 'İş';
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, 8).flatMap((rawTask) => {
      if (!rawTask || typeof rawTask !== 'object') return [];
      const task = rawTask as Record<string, unknown>;
      const title = typeof task.title === 'string' ? task.title.trim() : '';
      const date = typeof task.scheduled_date === 'string' ? task.scheduled_date : today;
      if (title.length < 2 || title.length > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
      const subtasks = Array.isArray(task.subtasks) ? task.subtasks.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter((item) => item.length >= 2 && item.length <= 120).slice(0, 12) : [];
      return [{ title, scheduled_date: date, subtasks }];
    }) : [];
    return { name, area, description: typeof parsed.description === 'string' ? parsed.description.slice(0, 1000) : '', tasks };
  } catch { return null; }
}

function validateBrowserEndpoint(provider: string, endpoint: string): string {
  if (provider !== 'ollama' && provider !== 'openai_compatible') {
    throw new Error('Desteklenmeyen AI sağlayıcısı.');
  }
  let parsed: URL;
  try {
    parsed = new URL(endpoint.trim());
  } catch {
    throw new Error('Geçersiz AI uç nokta URL adresi.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Güvenlik: AI uç noktasında kimlik bilgisi veya ek URL parametresi kullanılamaz.');
  }
  const host = parsed.hostname.toLowerCase();
  const localHost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  const localHttp = parsed.protocol === 'http:' && localHost;
  if (provider === 'ollama' && !localHttp) {
    throw new Error('Güvenlik: Ollama sohbet verileri yalnızca bu cihazdaki localhost servisine gönderilir.');
  }
  if (!localHttp && parsed.protocol !== 'https:') {
    throw new Error('Güvenlik: Uzak AI uç noktaları için HTTPS kullanılmalı.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export async function getOllamaRuntimeStatus(
  endpoint: string,
  model: string,
  embeddingModel = 'bge-m3'
): Promise<OllamaRuntimeStatus> {
  if (isTauri()) {
    return invoke<OllamaRuntimeStatus>('ai_ollama_status', { endpoint, model, embeddingModel });
  }

  try {
    const baseUrl = validateBrowserEndpoint('ollama', endpoint);
    const response = await fetch(`${baseUrl}/api/tags`, { redirect: 'error' });
    if (!response.ok) throw new Error(`Ollama yanıtı: ${response.status}`);
    const data = await response.json();
    const models = Array.isArray(data?.models)
      ? data.models.map((item: { name?: string; model?: string }) => item.name || item.model).filter(Boolean)
      : [];
    return {
      available: true,
      models,
      model_installed: models.includes(model),
      embedding_model_installed: models.includes(embeddingModel) || models.includes(`${embeddingModel}:latest`),
      error: null,
    };
  } catch {
    return {
      available: false,
      models: [],
      model_installed: false,
      embedding_model_installed: false,
      error: 'Ollama localhost:11434 üzerinde çalışmıyor veya erişilemiyor.',
    };
  }
}

export type AiTransport = (
  messages: AiChatMessage[],
  settings: AiAssistantSettings
) => Promise<string>;

const DEFAULT_TRANSPORT: AiTransport = async (messages, settings) => {
  if (!settings.enabled) {
    throw new Error('Yapay Zeka Asistanı ayarlardan devre dışı bırakılmış.');
  }

  if (isTauri()) {
    return invoke<string>('ai_chat_completion', {
      provider: settings.provider,
      endpoint: settings.endpoint,
      model: settings.model,
      apiKey: settings.api_key || null,
      thinkingEnabled: settings.thinking_enabled ?? true,
      contextWindow: settings.context_window ?? 8192,
      keepAlive: settings.model_keep_alive ?? '2m',
      messages,
    });
  }

  // Browser-only dev fallback when running Vite outside Tauri WebView
  const baseUrl = validateBrowserEndpoint(settings.provider, settings.endpoint);
  if (settings.provider === 'ollama') {
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        keep_alive: settings.model_keep_alive ?? '2m',
        messages,
        think: settings.thinking_enabled ?? true,
        options: { num_ctx: settings.context_window ?? 8192 },
        stream: false,
      }),
    });
    if (!resp.ok) {
      throw new Error(`Ollama isteği başarısız (${resp.status})`);
    }
    const data = await resp.json();
    return data?.message?.content || data?.response || '';
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.api_key) {
    headers.Authorization = `Bearer ${settings.api_key}`;
  }
  const completionUrl = baseUrl.endsWith('/v1')
    ? `${baseUrl}/chat/completions`
    : `${baseUrl}/v1/chat/completions`;
  const resp = await fetch(completionUrl, {
    method: 'POST',
    redirect: 'error',
    headers,
    body: JSON.stringify({
      model: settings.model,
      messages,
      temperature: 0.3,
    }),
  });
  if (!resp.ok) {
    throw new Error(`AI API isteği başarısız (${resp.status})`);
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || '';
};

export async function chatWithAi(
  messages: AiChatMessage[],
  settings: AiAssistantSettings,
  transport: AiTransport = DEFAULT_TRANSPORT
): Promise<string> {
  assertEnabled(settings);
  const response = await transport(messages, settings);
  return response.trim();
}

function quickModelSettings(settings: AiAssistantSettings): AiAssistantSettings {
  return {
    ...settings,
    model: settings.provider === 'ollama' ? settings.quick_model?.trim() || settings.model : settings.model,
    model_keep_alive: settings.provider === 'ollama' ? '0' : settings.model_keep_alive,
    thinking_enabled: false,
    context_window: Math.min(settings.context_window ?? 8192, 4096),
  };
}

export async function extractTaskProposalWithAi(
  request: string,
  today: string,
  projects: Array<{ id: string; name: string }>,
  settings: AiAssistantSettings,
  context: AiChatMessage[] = []
): Promise<AiTaskProposal | null> {
  const raw = await chatWithAi([
    {
      role: 'system',
      content: `Kullanıcının açıkça istediği görev oluşturma işlemini taslak veriye dönüştür. Uygulamada hiçbir şey oluşturma. Yalnızca tek JSON nesnesi döndür: {"action":"create_task"|"none","title":"...","scheduled_date":"YYYY-MM-DD","notes":"","project_id":null,"priority":null,"reminder_at":"HH:mm"|null,"remind_before_minutes":0|5|15|30,"recurrence_frequency":"daily"|"weekdays"|"weekly"|"monthly"|null,"recurrence_interval":1,"recurrence_weekdays":[1],"recurrence_month_day":null,"recurrence_end_date":null}. Tarih söylenmemişse bugünün tarihi olan ${today} kullan. Tekrarlama yalnızca kullanıcı açıkça istediyse ayarla; açıkça tekrarlamıyorsa frequency=null. “Her pazartesi” için weekly ve weekday 1 kullan; gün eşlemesi 1 Pazartesi…7 Pazar. Görevin başlığını kısa ve uygulanabilir tut. Birden çok olası anlam veya birden çok ayrı görev varsa action=none döndür. Kullanıcı soru soruyor, öneri istiyor veya yalnızca görevlerden bahsediyorsa action=none döndür. Hatırlatma istiyor ama saat belirtmiyorsa action=none döndür. Hatırlatma ve önceliği yalnızca kullanıcı açıkça belirttiyse ayarla. Proje ID'sini yalnızca verilen listedeki tam ID'den seç. Proje listesi: ${JSON.stringify(projects)}`,
    },
    ...context,
    { role: 'user', content: request },
  ], quickModelSettings(settings));
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (parsed.action !== 'create_task') return null;
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    if (title.length < 2 || title.length > 120) return null;
    const date = typeof parsed.scheduled_date === 'string' ? parsed.scheduled_date : today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const [year, month, day] = date.split('-').map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) return null;
    const projectId = typeof parsed.project_id === 'string' && projects.some((project) => project.id === parsed.project_id)
      ? parsed.project_id
      : null;
    const priority = ['low', 'medium', 'high'].includes(String(parsed.priority))
      ? parsed.priority as AiTaskProposal['priority']
      : null;
    return {
      title,
      scheduled_date: date,
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 2_000) : '',
      project_id: projectId,
      priority,
      reminder_at: typeof parsed.reminder_at === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(parsed.reminder_at)
        ? parsed.reminder_at
        : null,
      remind_before_minutes: [0, 5, 15, 30].includes(Number(parsed.remind_before_minutes))
        ? Number(parsed.remind_before_minutes)
        : null,
      recurrence_frequency: ['daily', 'weekdays', 'weekly', 'monthly'].includes(String(parsed.recurrence_frequency))
        ? parsed.recurrence_frequency as RecurrenceFrequency
        : null,
      recurrence_interval: Math.max(1, Math.min(52, Number(parsed.recurrence_interval) || 1)),
      recurrence_weekdays: Array.isArray(parsed.recurrence_weekdays)
        ? [...new Set(parsed.recurrence_weekdays.map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 7))]
        : [],
      recurrence_month_day: Number.isInteger(Number(parsed.recurrence_month_day)) && Number(parsed.recurrence_month_day) >= 1 && Number(parsed.recurrence_month_day) <= 31 ? Number(parsed.recurrence_month_day) : null,
      recurrence_end_date: typeof parsed.recurrence_end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.recurrence_end_date) && parsed.recurrence_end_date >= date ? parsed.recurrence_end_date : null,
    };
  } catch {
    return null;
  }
}

export async function extractRescheduleProposalWithAi(
  request: string,
  today: string,
  tasks: Array<{ id: string; title: string; scheduled_date: string | null; status: string }>,
  settings: AiAssistantSettings,
  context: AiChatMessage[] = []
): Promise<AiRescheduleProposal | null> {
  const candidates = tasks.filter((task) => task.status !== 'completed').slice(0, 250);
  const raw = await chatWithAi([
    {
      role: 'system',
      content: `Kullanıcının açıkça istediği tek bir mevcut görevi başka tarihe taşıma işlemini taslak olarak çıkar. Uygulamada işlem yapma. Yalnızca JSON döndür: {"action":"reschedule_task"|"none","task_id":"listedeki tam id","scheduled_date":"YYYY-MM-DD"}. Bugün ${today}. Kullanıcı tarih belirtmediyse none. Birden fazla göreve uyabilecek belirsiz ifade varsa none. Tam olarak bir listedeki görevi tanımlayamıyorsan none. Geçmiş tarih seçme. Kullanıcı sadece öneri veya soru soruyorsa none. AÇIK GÖREVLER: ${JSON.stringify(candidates)}`,
    },
    ...context,
    { role: 'user', content: request },
  ], quickModelSettings(settings));
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (parsed.action !== 'reschedule_task') return null;
    const taskId = typeof parsed.task_id === 'string' ? parsed.task_id : '';
    const scheduledDate = typeof parsed.scheduled_date === 'string' ? parsed.scheduled_date : '';
    if (!candidates.some((task) => task.id === taskId)) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || scheduledDate < today) return null;
    const date = new Date(`${scheduledDate}T12:00:00`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== scheduledDate) return null;
    return { task_id: taskId, scheduled_date: scheduledDate };
  } catch {
    return null;
  }
}

export async function streamChatWithAi(
  messages: AiChatMessage[],
  settings: AiAssistantSettings,
  onChunk: (content: string) => void,
  onCancelReady?: (cancel: () => Promise<void>) => void
): Promise<string> {
  assertEnabled(settings);
  if (!isTauri()) {
    validateBrowserEndpoint(settings.provider, settings.endpoint);
    const response = await DEFAULT_TRANSPORT(messages, settings);
    onChunk(response);
    return response.trim();
  }

  const requestId = `ai-${globalThis.crypto?.randomUUID?.() || Date.now()}`;
  onCancelReady?.(() => invoke('ai_cancel_chat', { requestId }));
  let responseText = '';
  const unlisten = await listen<{ request_id: string; content: string }>(
    'dali://ai-chat-chunk',
    (event) => {
      if (event.payload.request_id !== requestId || !event.payload.content) return;
      responseText += event.payload.content;
      onChunk(responseText);
    }
  );
  try {
    await invoke('ai_chat_stream', {
      requestId,
      provider: settings.provider,
      endpoint: settings.endpoint,
      model: settings.model,
      apiKey: settings.api_key || null,
      thinkingEnabled: settings.thinking_enabled ?? true,
      contextWindow: settings.context_window ?? 8192,
      keepAlive: settings.model_keep_alive ?? '2m',
      messages,
    });
    return responseText.trim();
  } finally {
    unlisten();
  }
}

function parseBulletLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)]|-\s*\[[ xX]\])\s*/, '').trim())
    .filter((line) => line.length >= 2 && !line.endsWith(':'));
}

function assertEnabled(settings: AiAssistantSettings): void {
  if (!settings.enabled) {
    throw new Error('Yapay Zeka Asistanı devre dışı. Ayarlardan etkinleştirebilirsiniz.');
  }
}

export async function extractTasksFromNoteWithAi(
  noteContent: string,
  settings: AiAssistantSettings,
  transport: AiTransport = DEFAULT_TRANSPORT
): Promise<string[]> {
  assertEnabled(settings);
  const content = noteContent.trim();
  if (!content) return [];

  const raw = await transport(
    [
      {
        role: 'system',
        content:
          'Sen minimalist bir verimlilik asistanısın. Verilen nottan uygulanabilir kısa görev maddeleri çıkar. Her satıra yalnızca bir görev yaz (- ile başlayan madde işareti kullan). Açıklama veya giriş cümlesi yazma.',
      },
      {
        role: 'user',
        content: `Aşağıdaki nottan yapılacak görev maddelerini Türkçe olarak çıkar:\n\n${content}`,
      },
    ],
    quickModelSettings(settings)
  );

  return parseBulletLines(raw);
}

export async function breakdownTaskWithAi(
  taskTitle: string,
  settings: AiAssistantSettings,
  transport: AiTransport = DEFAULT_TRANSPORT
): Promise<string[]> {
  assertEnabled(settings);
  const raw = await transport(
    [
      {
        role: 'system',
        content:
          'Karmaşık bir görevi 3-5 küçük, hemen başlanabilir alt adıma böl. Sadece `- ` ile başlayan satırlar döndür, ekstra açıklama ekleme.',
      },
      {
        role: 'user',
        content: `Görev: "${taskTitle}". Küçük alt adımlara böl.`,
      },
    ],
    quickModelSettings(settings)
  );

  return parseBulletLines(raw);
}

export async function draftWeeklySummaryWithAi(
  stats: { completedCount: number; plannedCount: number; focusMinutes: number },
  settings: AiAssistantSettings,
  transport: AiTransport = DEFAULT_TRANSPORT
): Promise<string> {
  assertEnabled(settings);
  const raw = await transport(
    [
      {
        role: 'system',
        content:
          'Kısa, sakin ve net bir haftalık verimlilik değerlendirmesi yaz (en fazla 3-4 cümle, Türkçe).',
      },
      {
        role: 'user',
        content: `Bu hafta ${stats.plannedCount} plandan ${stats.completedCount} görev tamamlandı ve toplam ${stats.focusMinutes} dakika odaklanıldı. Yapıcı bir özet yaz.`,
      },
    ],
    quickModelSettings(settings)
  );

  return raw.trim();
}
