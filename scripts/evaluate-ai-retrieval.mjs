// Synthetic-only Turkish RAG evaluation. Talks only to the local Ollama endpoint;
// it never opens or reads Dali's database or personal index.
const endpoint = (process.env.DALI_OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, '');
const model = process.env.DALI_EMBEDDING_MODEL || 'bge-m3';
const limit = 4;

const documents = [
  { id: 'finance-lumina-seo', title: 'Lumina Studio SEO tahsilatı', content: '2026 Mayıs SEO ve içerik yönetimi hizmeti için hedef tutar 18.000 TL. Kurum 11.000 TL gönderdi; kalan ödeme 7.000 TL. Son taksit notu: havale ayın 9’unda geldi.' },
  { id: 'finance-acme-ads', title: 'Acme reklam yönetimi ödemesi', content: 'Acme Dijital Medya reklam kampanyası yönetimi için Haziran ayında 24.000 TL ödedi. Bu dönemin tahsilatı tamamlandı, kalan tutar 0 TL.' },
  { id: 'finance-variable', title: 'Değişken ücretli müşteri', content: 'Pera Mimarlık için aylık hizmet bedeli henüz kesinleşmedi. Bu ay 3.500 TL kısmi ödeme alındı; tamamlanmayan bakiye daha sonra netleşecek.' },
  { id: 'finance-one-time', title: 'Tek seferlik danışmanlık geliri', content: '18 Ekim tarihinde marka konumlandırma danışmanlığından bir defaya mahsus 6.250 TL gelir kaydedildi.' },
  { id: 'finance-expense', title: 'Tasarım yazılımı gideri', content: 'Figma ve stok görsel abonelikleri için 4 Kasım tarihinde 1.480 TL gider girildi. Kategori: yazılım.' },
  { id: 'task-ui-review', title: 'Mobil uygulama tasarım incelemesi', content: 'Mobil uygulamanın arayüz tasarım incelemesini 12 Aralık Cuma gününe planla. Prototip bağlantısını müşteri toplantısından önce kontrol et.' },
  { id: 'task-invoice', title: 'Kasım faturalarını gönder', content: 'Kasım ayı hizmet faturalarını Acme ve Lumina ekiplerine gönder; ödeme vadelerini kontrol et.' },
  { id: 'task-backup', title: 'Yedek dosyalarını doğrula', content: 'Harici diskteki Dali ve proje yedeklerinin açıldığını doğrula, sonuçları bakım notuna yaz.' },
  { id: 'task-doctor', title: 'Diş hekimi randevusu', content: 'Perşembe öğleden sonra diş hekimi randevusu al ve takvimde hatırlatma oluştur.' },
  { id: 'project-mobile', title: 'Mobil uygulama yenileme projesi', content: 'Müşteri için Android ve iOS mobil uygulamasının navigasyonunu sadeleştir. Tasarım teslimi Aralık ortası.' },
  { id: 'project-seo', title: 'Organik arama büyümesi', content: 'Lumina Studio web sitesi için teknik SEO, içerik planı ve organik trafik raporlaması.' },
  { id: 'project-brand', title: 'Marka kimliği çalışması', content: 'Pera markası için logo, renk paleti ve görsel kimlik kılavuzu hazırlama projesi.' },
  { id: 'note-client-meeting', title: 'Müşteri toplantısı notları', content: 'Sunum bütçesi 85.000 TL olarak konuşuldu. İlk taslak salı paylaşılacak; erişilebilirlik ve mobil görünüm ayrı kontrol edilecek.' },
  { id: 'clipboard-recipe', title: 'Pano: yeşil çaylı soğuk içecek', content: 'Kopyaladığım tarif: soğuk yeşil çay, limon suyu, taze nane ve bir tatlı kaşığı bal. Buzla servis et.' },
  { id: 'note-computer', title: 'Dizüstü fan sesi çözümü', content: 'Fan sesi artınca hava kanallarını temizle, görev yöneticisinde CPU kullanan uygulamaları kapat ve güç modunu dengeliye al.' },
  { id: 'note-assistant', title: 'Dali yerel AI ayarları', content: 'Düşünme modunda Qwen 9B, hızlı yanıtta 4B, anlamsal aramada BGE-M3 kullan. Ollama yerel bilgisayarda çalışır.' },
  { id: 'calendar-tax', title: 'Vergi ödeme günü', content: 'Geçici vergi son ödeme tarihi 17 Aralık. Muhasebeciden dekontu iste ve finans notuna ekle.' },
  { id: 'calendar-birthday', title: 'Ece doğum günü', content: 'Ece’nin doğum günü 21 Aralık. Hediye olarak seramik atölyesi için rezervasyon düşün.' },
  { id: 'habit-reading', title: 'Akşam okuma alışkanlığı', content: 'Yatmadan önce 20 dakika kitap oku. Bu hafta pazartesi ve çarşamba tamamlandı.' },
  { id: 'routine-monday', title: 'Pazartesi sabah rutini', content: 'Haftaya planı gözden geçir, takvimi kontrol et, ilk odak görevini seç ve e-postaları sırala.' },
  { id: 'focus-proposal', title: 'Teklif hazırlama odak oturumu', content: '45 dakika boyunca Lumina için SEO teklifini hazırla. Odak oturumu tamamlandı, ara verildi.' },
  { id: 'clipboard-meeting-link', title: 'Kopyalanan toplantı bağlantısı', content: 'Google Meet davet bağlantısı: meet.google.com/abc-defg-hij. Müşteri görüşmesi 14:30’da.' },
  { id: 'clipboard-bank', title: 'Kopyalanan IBAN notu', content: 'Ödeme hesabı açıklaması: TR12 0006 2000 1234 5678 9012 34, alıcı Dali Studio.' },
  { id: 'capture-invoice', title: 'Ekran görüntüsü: e-fatura', content: 'OCR metni: Fatura numarası DAL2026-114, toplam 8.420,00 TL, ödeme tarihi 30.11.2026.' },
  { id: 'capture-calendar', title: 'Ekran görüntüsü: toplantı takvimi', content: 'OCR metni: Lumina Studio toplantısı 9 Aralık Salı saat 14:30, gündem SEO sonuçları ve yeni içerikler.' },
  { id: 'finance-lumina-history', title: 'Lumina Studio ödeme geçmişi', content: 'Mart 16.000 TL, Nisan 18.000 TL, Mayıs 11.000 TL ödeme alındı. Mayıs kalan tutar 7.000 TL. SEO hizmeti ve raporlama.' },
  { id: 'note-content-plan', title: 'Aralık içerik takvimi', content: 'Instagram için haftada üç gönderi hazırla. İlk hafta ürün fotoğrafları, ikinci hafta müşteri hikayeleri yayınlanacak.' },
  { id: 'task-analytics', title: 'Kampanya dönüşüm raporu', content: 'Reklam kampanyası dönüşüm oranını ve tıklama başı maliyeti analiz et; aylık raporu cuma teslim et.' },
  { id: 'project-office', title: 'Ofis çalışma alanı düzeni', content: 'Masa ergonomisi, kablo kanalı ve toplantı odası aydınlatması iyileştirmelerini planla.' },
  { id: 'note-travel', title: 'İzmir hafta sonu planı', content: 'Cumartesi sabahı İzmir’e trenle git. Alsancak’ta konakla ve pazar akşamı dön.' },
  { id: 'task-password', title: 'Hesap güvenliğini gözden geçir', content: 'Önemli servislerde iki aşamalı doğrulamayı aç ve kullanılmayan oturumları kapat.' },
  { id: 'note-coffee', title: 'Filtre kahve demleme', content: 'V60 için 15 gram orta öğütülmüş kahve ve 250 ml su kullan. Demleme süresi yaklaşık 2 dakika 30 saniye.' },
  { id: 'finance-server', title: 'Sunucu yenileme gideri', content: 'Bulut sunucu ve alan adı yenilemesi için Aralık ayında 2.100 TL gider bekleniyor.' },
  { id: 'calendar-launch', title: 'Uygulama beta yayını', content: 'Mobil uygulamanın beta test davetlerini 15 Aralık günü kullanıcılara gönder.' },
  { id: 'focus-writing', title: 'Teknik yazı odak süresi', content: 'Yerel yedekleme rehberi için 35 dakikalık odak oturumu yapıldı.' },
  { id: 'note-photography', title: 'Ürün fotoğrafı ışık notu', content: 'Yumuşak gün ışığı kullan, arka planı açık tut ve çekimden önce lensi temizle.' },
];

const queries = [
  { query: 'Lumina SEO hizmetinde bu ay müşteriden ne kadar daha alacağım?', relevant: ['finance-lumina-seo', 'finance-lumina-history'] },
  { query: 'Acme reklam parasını yatırdı mı, borç kaldı mı?', relevant: ['finance-acme-ads'] },
  { query: 'Ücreti netleşmeyen kuruma kısmi ödeme kaydetmiş miyim?', relevant: ['finance-variable'] },
  { query: 'Marka danışmanlığından bir defalık ne kadar para geldi?', relevant: ['finance-one-time'] },
  { query: 'Kasımda tasarım programlarına kaç lira harcamışım?', relevant: ['finance-expense'] },
  { query: 'Mobil arayüzü hangi tarihte gözden geçireceğim?', relevant: ['task-ui-review', 'project-mobile'] },
  { query: 'Müşterilere faturaları yollamam gerekiyor mu?', relevant: ['task-invoice'] },
  { query: 'Harici diskte yedekleri kontrol edeceğim iş hangisiydi?', relevant: ['task-backup'] },
  { query: 'Dişçiye gitmek için bir hatırlatıcı var mı?', relevant: ['task-doctor'] },
  { query: 'Android ve iOS uygulaması için hangi proje açık?', relevant: ['project-mobile'] },
  { query: 'Lumina sitesinin organik görünürlüğüyle ilgili çalışma?', relevant: ['project-seo', 'finance-lumina-seo'] },
  { query: 'Pera için kurumsal logo renk ve görsel kılavuzu', relevant: ['project-brand'] },
  { query: 'Müşteri sunumunda konuştuğumuz bütçe kaçtı?', relevant: ['note-client-meeting'] },
  { query: 'Daha önce panoya aldığım yeşil çay içeceği nasıl hazırlanıyor?', relevant: ['clipboard-recipe'] },
  { query: 'Bilgisayar fanı çok ses çıkarırsa ne yapıyordum?', relevant: ['note-computer'] },
  { query: 'Yerel yapay zeka için hangi üç modeli seçmiştik?', relevant: ['note-assistant'] },
  { query: 'Geçici verginin son ödeme tarihi ne zamandı?', relevant: ['calendar-tax'] },
  { query: 'Ece için hangi özel gün yaklaşıyor?', relevant: ['calendar-birthday'] },
  { query: 'Kitap okuma alışkanlığımı son günlerde yaptım mı?', relevant: ['habit-reading'] },
  { query: 'Pazartesi sabah ilk yapacağım rutin adımları', relevant: ['routine-monday'] },
  { query: 'SEO teklifini hazırlamak için tamamladığım odak seansı', relevant: ['focus-proposal'] },
  { query: 'Dali dışında kopyaladığım toplantı adresi hangisiydi?', relevant: ['clipboard-meeting-link'] },
  { query: 'Finans hesabına ait IBAN bilgisini bul', relevant: ['clipboard-bank'] },
  { query: 'DAL2026-114 numaralı faturanın toplamı nedir?', relevant: ['capture-invoice'] },
  { query: 'Ekran görüntüsündeki Lumina görüşmesi saat kaçta?', relevant: ['capture-calendar'] },
  { query: 'Aralıkta Instagram gönderilerini hangi sıklıkta yayınlayacağım?', relevant: ['note-content-plan'] },
  { query: 'Reklam tıklama maliyeti ve kampanya performans raporu', relevant: ['task-analytics'] },
  { query: 'Toplantı odasında ışığı iyileştireceğim proje?', relevant: ['project-office'] },
  { query: 'İzmir yolculuğuna hangi gün trenle çıkacaktım?', relevant: ['note-travel'] },
  { query: 'Hesaplarımı iki aşamalı doğrulama ile korumak için görev', relevant: ['task-password'] },
  { query: 'V60 kahve için kaç gram ve ne kadar su kullanılıyor?', relevant: ['note-coffee'] },
  { query: 'Yaklaşan bulut barındırma ve alan adı maliyeti', relevant: ['finance-server'] },
  { query: 'Beta sürümünü kullanıcılara ne zaman göndereceğim?', relevant: ['calendar-launch'] },
  { query: 'Yedekleme rehberi yazısı için kaç dakika odaklandım?', relevant: ['focus-writing'] },
  { query: 'Ürün çekiminde ışık ve lensle ilgili notlar', relevant: ['note-photography'] },
  { query: 'Dali’deki masa görevlerimi hangi renkte gruplandırdım?', relevant: [] },
  { query: 'Yarın İstanbul’da yağmur yağacak mı?', relevant: [] },
  { query: 'Geçen ay kaç kilometre yürüdüm?', relevant: [] },
  { query: 'Köpeğimin veteriner raporunda ne yazıyor?', relevant: [] },
  { query: 'Şirketimin vergi numarası nedir?', relevant: [] },
  { query: 'Akşam yemeği için fırında somon tarifi', relevant: [] },
];

async function embed(input) {
  const response = await fetch(`${endpoint}/api/embed`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, input, keep_alive: '0' }),
  });
  if (!response.ok) throw new Error(`Ollama embedding isteği başarısız: HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.embeddings) || data.embeddings.length !== input.length) {
    throw new Error('Ollama beklenen sayıda embedding döndürmedi.');
  }
  const dimension = data.embeddings[0]?.length;
  if (!dimension || data.embeddings.some((vector) => vector.length !== dimension || vector.some((n) => !Number.isFinite(n)))) {
    throw new Error('Embedding boyutları geçersiz.');
  }
  return data.embeddings;
}

const stopWords = new Set('acaba ama bana bende benim bir bu da daha de en fakat gibi hangi ile için mi mı mu mü nasıl ne neden nerede nereye olan olarak şu ve veya ya yani'.split(' '));
function trLower(text) { return text.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase(); }
function lexicalScore(query, content) {
  const terms = [...new Set(trLower(query).split(/[^\p{L}\p{N}]+/u).filter((term) => [...term].length > 1 && !stopWords.has(term)))];
  if (!terms.length) return 0;
  const haystack = trLower(content);
  return terms.filter((term) => haystack.includes(term)).length / terms.length;
}
function cosine(left, right) {
  let dot = 0, ln = 0, rn = 0;
  for (let i = 0; i < left.length; i += 1) { dot += left[i] * right[i]; ln += left[i] ** 2; rn += right[i] ** 2; }
  return ln && rn ? Math.max(0, Math.min(1, dot / Math.sqrt(ln * rn))) : 0;
}
function metrics(weight, cutoff, documentVectors, queryVectors, queryIndexes = queries.map((_, index) => index)) {
  let tp = 0, fp = 0, fn = 0, reciprocal = 0, answerable = 0, hits = 0;
  queryIndexes.forEach((queryIndex) => {
    const item = queries[queryIndex];
    const ranked = documents.map((document, docIndex) => {
      const semantic = cosine(queryVectors[queryIndex], documentVectors[docIndex]);
      const lexical = lexicalScore(item.query, `${document.title}\n${document.content}`);
      return { id: document.id, score: weight * semantic + (1 - weight) * lexical };
    }).filter((item) => item.score > cutoff).sort((a, b) => b.score - a.score).slice(0, limit);
    const relevant = new Set(item.relevant);
    const matches = ranked.filter((candidate) => relevant.has(candidate.id));
    tp += matches.length;
    fp += ranked.length - matches.length;
    fn += relevant.size - matches.length;
    if (relevant.size) {
      answerable += 1;
      if (matches.length) {
        hits += 1;
        reciprocal += 1 / (ranked.findIndex((candidate) => relevant.has(candidate.id)) + 1);
      }
    }
  });
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1 = 2 * precision * recall / Math.max(1e-12, precision + recall);
  const mrrAt4 = reciprocal / answerable;
  const hitAt4 = hits / answerable;
  return { precision, recall, f1, mrrAt4, hitAt4, objective: 0.55 * f1 + 0.35 * mrrAt4 + 0.10 * hitAt4 };
}

const [documentVectors, queryVectors] = await Promise.all([
  embed(documents.map((document) => `${document.title}\n${document.content}`)),
  embed(queries.map((item) => item.query)),
]);
const trainingQueryIndexes = queries.map((_, index) => index).filter((index) => index % 3 !== 0);
const holdoutQueryIndexes = queries.map((_, index) => index).filter((index) => index % 3 === 0);
const baseline = metrics(0.82, 0.08, documentVectors, queryVectors);
const trainingBaseline = metrics(0.82, 0.08, documentVectors, queryVectors, trainingQueryIndexes);
const holdoutBaseline = metrics(0.82, 0.08, documentVectors, queryVectors, holdoutQueryIndexes);
const candidates = [];
for (let step = 0; step <= 20; step += 1) {
  const weight = step / 20;
  for (let thresholdStep = 2; thresholdStep <= 100; thresholdStep += 1) {
    const cutoff = thresholdStep / 100;
    candidates.push({ weight, cutoff, ...metrics(weight, cutoff, documentVectors, queryVectors, trainingQueryIndexes) });
  }
}
candidates.sort((a, b) => b.objective - a.objective || b.precision - a.precision || b.mrrAt4 - a.mrrAt4);
const best = candidates[0];
const bestLexical = [...candidates].filter((candidate) => candidate.weight === 0)
  .sort((a, b) => b.objective - a.objective || b.precision - a.precision || b.mrrAt4 - a.mrrAt4)[0];
const report = {
  synthetic_only: true,
  endpoint,
  model,
  documents: documents.length,
  queries: queries.length,
  answerable_queries: queries.filter((item) => item.relevant.length).length,
  no_answer_queries: queries.filter((item) => !item.relevant.length).length,
  calibration_queries: trainingQueryIndexes.length,
  holdout_queries: holdoutQueryIndexes.length,
  top_k: limit,
  metric_definition: 'Grid objective = 0.55 * micro-F1@4 + 0.35 * MRR@4 on answerable queries + 0.10 * hit-rate@4 on answerable queries. No-answer queries contribute false positives to precision.',
  baseline: { semantic_weight: 0.82, lexical_weight: 0.18, cutoff: 0.08, ...baseline },
  training_baseline: { semantic_weight: 0.82, lexical_weight: 0.18, cutoff: 0.08, ...trainingBaseline },
  holdout_baseline: { semantic_weight: 0.82, lexical_weight: 0.18, cutoff: 0.08, ...holdoutBaseline },
  calibrated: {
    semantic_weight: best.weight,
    lexical_weight: 1 - best.weight,
    cutoff: best.cutoff,
    training: best,
    holdout: metrics(best.weight, best.cutoff, documentVectors, queryVectors, holdoutQueryIndexes),
  },
  lexical_fallback_calibration: {
    semantic_weight: 0,
    lexical_weight: 1,
    cutoff: bestLexical.cutoff,
    training: bestLexical,
    holdout: metrics(0, bestLexical.cutoff, documentVectors, queryVectors, holdoutQueryIndexes),
  },
  near_best: candidates.slice(0, 12).map(({ weight, cutoff, precision, recall, f1, mrrAt4, hitAt4, objective }) => ({
    weight, cutoff, precision, recall, f1, mrrAt4, hitAt4, objective,
    holdout: metrics(weight, cutoff, documentVectors, queryVectors, holdoutQueryIndexes),
  })),
};
console.log(JSON.stringify(report, null, 2));
