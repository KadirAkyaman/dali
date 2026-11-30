import { describe, expect, it } from 'vitest';
import { ClipboardEntry } from '../types/clipboardCapture';
import { isClipboardSearchRequest, searchClipboardHistory } from './aiClipboardTools';

const entry = (id: string, text: string): ClipboardEntry => ({
  id, kind: 'text', text, preview: text, char_count: text.length, line_count: 1,
  image_path: null, width: null, height: null, pinned: false, created_at: '2026-11-30T19:00:00Z',
});

describe('AI clipboard search', () => {
  it('finds exact numeric-only clipboard content without asking the model to interpret it', () => {
    const result = searchClipboardHistory(
      'Daha önce kopyaladığım metinlerde rakam olan var onu bulabilir misin?',
      [entry('mixed', 'Fatura no: 480092'), entry('digits', '0000480092'), entry('words', 'toplantı notu')],
    );
    expect(result?.answer).toContain('480092');
    expect(result?.answer).toContain('0000480092');
    expect(result?.sources.map((source) => source.source_id)).toEqual(['mixed', 'digits']);
  });

  it('uses recent clipboard context for numeric-only clarification follow-ups', () => {
    const query = 'Metin değil sayılardan oluşuyor';
    expect(isClipboardSearchRequest(query, true)).toBe(true);
    const result = searchClipboardHistory(query, [entry('number', '1234567890'), entry('text', 'A-12345')], true);
    expect(result?.answer).toContain('Yalnızca sayılardan oluşan pano kayıtları');
    expect(result?.answer).toContain('1234567890');
    expect(result?.answer).not.toContain('A-12345');
  });

  it('reports a real no-match result rather than inventing clipboard contents', () => {
    const result = searchClipboardHistory('Panoda rakam ara', [entry('words', 'sadece harfler')]);
    expect(result?.answer).toContain('1 metin kaydını');
    expect(result?.answer).toContain('bulamadım');
    expect(result?.sources).toEqual([]);
  });
});
