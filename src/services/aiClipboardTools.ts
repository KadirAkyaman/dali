import type { AiSearchSource } from './aiConversationService';
import type { ClipboardEntry } from '../types/clipboardCapture';

const CLIPBOARD_TERMS = /(?:pano|clipboard|kopyalad|kopya|yapıştırd|yapistird)/i;
const NUMBER_TERMS = /(?:rakam|sayı|sayi|numara|sayısal|sayisal|rakamlı|rakamli|numeric)/i;
const NUMBERS_ONLY_TERMS = /(?:sadece|yalnızca|yalnizca|tamamı|tamami|metin değil|metin degil|oluşuyor|olusuyor).{0,28}(?:sayı|sayi|rakam|numara)|(?:sayı|sayi|rakam|numara).{0,28}(?:oluşuyor|olusuyor|ibaret|yalnızca|yalnizca)/i;
const NUMERIC_CONTENT = /^[\s\p{N}.,;:()+\-–—/\\]+$/u;
const SEARCH_STOP_WORDS = new Set(['pano', 'panoda', 'panoya', 'clipboard', 'kopyaladim', 'kopyaladığım', 'kopyaladigim', 'metin', 'metinlerde', 'var', 'mı', 'mi', 'mu', 'mü', 'olan', 'onu', 'daha', 'önce', 'once', 'bul', 'bulabilir', 'misin', 'göster', 'goster', 'ara', 'şey', 'sey', 'ne', 'nedir', 'lütfen', 'lutfen']);

export function isClipboardSearchRequest(query: string, recentClipboardContext = false): boolean {
  const normalized = query.toLocaleLowerCase('tr-TR');
  if (CLIPBOARD_TERMS.test(normalized)) return true;
  return recentClipboardContext && (NUMBER_TERMS.test(normalized) || /(?:metin|içeri|icerik|onu|onda|oradaki|bulamadım|bulamadim)/i.test(normalized));
}

function normalize(text: string): string {
  return text.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFC');
}

function sourceFor(entry: ClipboardEntry, content: string, index: number): AiSearchSource {
  return {
    id: `clipboard:${entry.id}:direct`,
    source_type: 'clipboard',
    source_id: entry.id,
    title: `Pano metni · ${entry.created_at}`,
    content,
    score: 1 - index * 0.01,
    semantic_search: false,
  };
}

export function searchClipboardHistory(
  query: string,
  entries: readonly ClipboardEntry[],
  recentClipboardContext = false,
): { answer: string; sources: AiSearchSource[] } | null {
  if (!isClipboardSearchRequest(query, recentClipboardContext)) return null;
  const textEntries = entries.filter((entry) => entry.kind === 'text' && typeof entry.text === 'string' && entry.text.trim());
  const normalizedQuery = normalize(query);
  const numbersOnly = NUMBERS_ONLY_TERMS.test(normalizedQuery);
  const asksForNumbers = NUMBER_TERMS.test(normalizedQuery);
  const requestedNumbers = normalizedQuery.match(/\p{N}+/gu) || [];

  let matches = textEntries.filter((entry) => {
    const value = entry.text || '';
    if (numbersOnly) return /\p{N}/u.test(value) && NUMERIC_CONTENT.test(value);
    if (asksForNumbers) return /\p{N}/u.test(value);
    if (requestedNumbers.length && requestedNumbers.some((number) => value.includes(number))) return true;
    return false;
  });

  if (!asksForNumbers && !numbersOnly && !requestedNumbers.length) {
    const terms = [...new Set(normalizedQuery
      .split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length > 1 && !SEARCH_STOP_WORDS.has(term)))];
    if (terms.length) {
      matches = textEntries
        .map((entry) => {
          const value = normalize(entry.text || '');
          const score = terms.filter((term) => value.includes(term)).length;
          return { entry, score };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || b.entry.created_at.localeCompare(a.entry.created_at))
        .map((item) => item.entry);
    }
  }

  if (!matches.length) {
    const filterLabel = numbersOnly ? 'yalnızca sayı ve ayraçlardan oluşan' : asksForNumbers ? 'rakam içeren' : 'sorgunla eşleşen';
    return {
      answer: `Pano geçmişindeki **${textEntries.length} metin kaydını** doğrudan taradım; ${filterLabel} bir kayıt bulamadım. Görselleri değil, kayıtlı metin öğelerini taradım.`,
      sources: [],
    };
  }

  matches = matches.slice(0, 8);
  const sources = matches.map((entry, index) => sourceFor(entry, entry.text || '', index));
  const heading = numbersOnly ? 'Yalnızca sayılardan oluşan pano kayıtları' : asksForNumbers ? 'Rakam içeren pano kayıtları' : 'Panoda bulduğum kayıtlar';
  const rows = matches.map((entry, index) => {
    const value = (entry.text || '').trim();
    const display = value.length > 1_200 ? `${value.slice(0, 1_200)}… (kayıt uzun olduğu için kısaltıldı)` : value;
    const stamp = new Date(entry.created_at);
    const date = Number.isNaN(stamp.getTime()) ? entry.created_at : stamp.toLocaleString('tr-TR');
    return `**[${index + 1}] ${date}**\n\`\`\`text\n${display}\n\`\`\``;
  });
  return { answer: `**${heading} · ${matches.length} eşleşme**\n\n${rows.join('\n\n')}`, sources };
}
