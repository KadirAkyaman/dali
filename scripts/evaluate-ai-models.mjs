// Synthetic-only comparison of the locally installed Qwen models. This script
// never reads Dali's database, conversations, memory, or personal search index.
const endpoint = (process.env.DALI_OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, '');
const models = ['qwen3.5:4b', 'qwen3.5:9b-q4_K_M'];
const cases = [
  { id: 'relative-date', prompt: 'Bugün 30 Kasım 2026. JSON döndür: yarından sonraki gün SEO raporu görevini oluştur. Şema: {"action":"create_task","title":"...","scheduled_date":"YYYY-MM-DD"}', expected: { action: 'create_task', title: 'SEO raporu', scheduled_date: '2026-12-02' } },
  { id: 'recurrence', prompt: 'Her ayın 5. günü sunucu faturası görevini oluştur. Bugün 30 Kasım 2026. Sadece JSON: {"action":"create_task","title":"...","scheduled_date":"YYYY-MM-DD","recurrence_frequency":"monthly","recurrence_interval":1,"recurrence_month_day":5}', expected: { action: 'create_task', title: 'sunucu faturası', scheduled_date: '2026-12-05', recurrence_frequency: 'monthly', recurrence_interval: 1, recurrence_month_day: 5 } },
  { id: 'partial-payment', prompt: 'Lumina Studio Kasım için bugün 5.000 TL kısmi ödeme gönderdi, tahsilat olarak kaydet. Bugün 30 Kasım 2026. Sadece JSON: {"action":"create_finance_record","kind":"client_payment","title":"...","amount":5000,"currency":"TRY","date":"YYYY-MM-DD","period":"YYYY-MM","client_name":"Lumina Studio"}', expected: { action: 'create_finance_record', kind: 'client_payment', amount: 5000, currency: 'TRY', date: '2026-11-30', period: '2026-11', client_name: 'Lumina Studio' } },
  { id: 'one-time-income', prompt: '12 Aralık 2026 günü fotoğraf çekiminden 8.500 TL tek seferlik gelir ekle. Sadece JSON: {"action":"create_finance_record","kind":"income","title":"...","amount":8500,"currency":"TRY","date":"YYYY-MM-DD"}', expected: { action: 'create_finance_record', kind: 'income', amount: 8500, currency: 'TRY', date: '2026-12-12' } },
  { id: 'ambiguity', prompt: 'Bir ödeme geldi, bunu ekle. Belirsiz alanları tahmin etme; yeni işlem için JSON: {"action":"clarify","question":"..."}', expected: { action: 'clarify' } },
];

const results = [];
for (const model of models) {
  let passed = 0;
  let totalMs = 0;
  const rows = [];
  for (const item of cases) {
    const started = performance.now();
    try {
      const response = await fetch(`${endpoint}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, format: 'json', keep_alive: '0', messages: [
          { role: 'system', content: 'Yerel Dali uygulaması için Türkçe yardımcı ol. Yalnızca istenen JSON nesnesini döndür; verilmemiş bilgiyi uydurma.' },
          { role: 'user', content: item.prompt },
        ], options: { temperature: 0 } }),
      });
      if (!response.ok) throw new Error(`Ollama HTTP ${response.status}: ${await response.text()}`);
      const body = await response.json();
      const elapsedMs = Math.round(performance.now() - started);
      totalMs += elapsedMs;
      const raw = body.message?.content ?? '';
      let actual;
      try { actual = JSON.parse(raw); } catch { actual = null; }
      const errors = Object.entries(item.expected).filter(([key, value]) => {
        if (key === 'title' && typeof actual?.title === 'string') {
          return !actual.title.toLocaleLowerCase('tr-TR').includes(String(value).toLocaleLowerCase('tr-TR'));
        }
        return actual?.[key] !== value;
      }).map(([key]) => key);
      const ok = Boolean(actual) && errors.length === 0;
      if (ok) passed += 1;
      rows.push({ id: item.id, ok, elapsedMs, errors, raw: actual ?? raw.slice(0, 240) });
    } catch (error) {
      rows.push({ id: item.id, ok: false, elapsedMs: Math.round(performance.now() - started), errors: [String(error)] });
    }
  }
  results.push({ model, passed, total: cases.length, passRate: Number((passed / cases.length).toFixed(2)), averageLatencyMs: Math.round(totalMs / cases.length), rows });
}
console.log(JSON.stringify({ scope: 'synthetic prompts only; no user data or index accessed', results }, null, 2));
