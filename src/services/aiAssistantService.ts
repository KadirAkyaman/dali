import { invoke, isTauri } from '@tauri-apps/api/core';
import { AiAssistantSettings } from '../types/settings';

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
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
      messages,
    });
  }

  // Browser-only dev fallback when running Vite outside Tauri WebView
  const baseUrl = settings.endpoint.replace(/\/+$/, '');
  if (settings.provider === 'ollama') {
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        messages,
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
  const resp = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: 'POST',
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
    settings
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
    settings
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
    settings
  );

  return raw.trim();
}
