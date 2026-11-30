# Dali Yardımcı: Kurulum ve Kullanım

Dali Yardımcı; sohbet, sohbet geçmişi, yerel hafıza, Dali kayıtlarında arama ve kullanıcı onaylı görev işlemleri sunar. Sohbet modeli ve RAG embedding modeli, yerel kurulumda Ollama üzerinden çalışır.

## 1. Yerel modeli kur

1. [Ollama for Windows](https://ollama.com/download/windows) uygulamasını kurup çalıştır.
2. PowerShell veya Komut İstemi’nde modelleri indir:

   ```powershell
   ollama pull qwen3.5:9b-q4_K_M
   ollama pull qwen3.5:4b
   ollama pull bge-m3
   ```

   9B `Q4_K_M` modeli yaklaşık 6,6 GB, 4B modeli 3,3–4,0 GB, BGE-M3 embedding modeli 1,2 GB disk alanı kullanır. Bunlar dosya boyutlarıdır; çalışma belleği bağlam uzunluğuna ve Ollama sürümüne göre değişir. Düşünme modu açıkken 9B, kapalıyken 4B kullanılır. Hızlı işlemler ve embedding isteği bittiğinde ilgili model bellekten boşaltılır. [Ollama Qwen3.5 kataloğu](https://ollama.com/library/qwen3.5), [Qwen3.5 etiketleri](https://ollama.com/library/qwen3.5/tags), [BGE-M3 kataloğu](https://ollama.com/library/bge-m3)

3. Dali’de **Ayarlar → AI Yardımcı** bölümünden yardımcısını etkinleştir. Sağlayıcıyı **Yerel Ollama**, adresi `http://localhost:11434`, ana sohbet modelini `qwen3.5:9b-q4_K_M`, hızlı işlemler modelini `qwen3.5:4b`, embedding modelini `bge-m3` olarak bırak.
4. **Bağlantıyı kontrol et** ile Ollama ve modellerin hazır olduğunu doğrula.
5. Başlangıç için 8K bağlamı kullan. Sohbet mesaj kutusunun altındaki **Düşünme · 9B / Hızlı · 4B** anahtarıyla modu değiştirebilirsin; aynı ayar Ayarlar’da da bulunur. Düşünme açıkken 9B ana modeli, kapalıyken hızlı 4B modeli kullanılır. Görev/not çıkarma, görev parçalama ve özetleme 4B’ye yönlenir. 9B yanıtı yavaşsa hızlı moda geç.

Yerel Ollama’da düşünme modu açıkken modelin iç muhakemesi sohbet ekranına veya konuşma geçmişine aktarılmaz; Dali yalnızca nihai yanıt içeriğini işler. Ollama, düşünme metnini ayrı `thinking` alanında, yanıtı `content` alanında taşır ([Ollama Thinking API](https://github.com/ollama/ollama/blob/main/docs/capabilities/thinking.mdx)).

Ollama seçiliyken Dali sohbet içeriğini yalnızca aynı cihazdaki loopback servisine yollar. OpenAI uyumlu sağlayıcı seçmek sohbet mesajlarını, seçili Dali kayıtlarından eşleşen RAG parçalarını ve eşleşen kalıcı hafıza bilgilerini seçtiğin HTTPS servisine gönderir; bu seçimi yalnızca sağlayıcıya veri göndermeyi bilerek istiyorsan yap. BYOK sohbeti kullanırken de RAG indeksleme ve embedding yerel Ollama/BGE-M3 üzerinden kalır; Ayarlar’daki **Yerel RAG bağlantısını kontrol et** düğmesi Ollama ve embedding modelini doğrular. **Dali kaynakları** bölümünden uzak modele gönderilmesini istemediğin finans, pano veya ekran görüntüsü kaynaklarını kapat. API anahtarını uç nokta URL’sine yazma.

## 2. Dali verilerini aramaya bağla (RAG)

1. **Dali Yardımcı** sayfasını aç.
2. İstersen Ayarlar’daki **Dali kaynakları** listesinden hangi alanların aranacağını seç. Finans ve pano gibi hassas alanları kapatabilirsin.
3. Yardımcı ekranındaki **Veri dizini** düğmesine basarak ilk indeksi oluştur.
4. Dizin sayısı, hazır yerel arama kayıtlarının toplamıdır. Yanıtlardaki kaynak düğmeleri kayıt türünü ve aramanın anlamsal mı sözcüksel mi olduğunu gösterir; tıklayarak bulunan yerel metin/OCR içeriğinin kısa önizlemesini açabilirsin.
   Yardımcı ayrıca başlık/içerik metninin ve serileştirilmiş embedding vektörlerinin UTF-8 bayt toplamını yaklaşık boyut olarak gösterir. Bu ölçüm kişisel kayıtları dışarı vermez; SQLite dosyasının sayfa ve indeks ek yükünü kapsamaz.
5. İndeksin kayıt değiştikçe yenilenmesini istiyorsan **Otomatik kapalı** düğmesine basıp aç. Bu seçenek varsayılan olarak kapalıdır. Kapalıyken değişikliklerden sonra **Veri dizini**ni elle yenile.

Uzun not, pano metni, OCR ve finans geçmişleri embedding sınırına sığacak örtüşmeli parçalara ayrılarak indekslenir. Arama bu parçaları ayrı değerlendirir; yanıt kaynakları aynı Dali kaydını bir kez gösterir ve kaydı açarken özgün kayıt kimliği korunur. Bağlama ve sohbet geçmişindeki kaynak önizlemesine parçanın başından kesmek yerine soruyla eşleşen metin bölümü alınır. Yeniden indeksleme tamamlanana kadar önceki indeks veritabanında korunur.

Bir kaynağın kapsamını kapatınca o kaynak hemen arama sorgularından çıkarılır. Otomatik indeksleme kapalıysa kapsam dışı içeriğin yerel veritabanındaki eski kopyası, **Veri dizini**ni elle yenilediğinde temizlenir.

Eski Dali sürümünden yükseltme yaptıysan, sohbet ekranındaki **Veri dizini · yenile** uyarısına bas. Eski dizin yeniden indeksleme bitene kadar çalışmaya devam eder; işlem tamamlanınca yeni parçalı arama biçimi kullanılır.

Dali kaynak indeksindeki her kayıt, vektörün hangi embedding modeliyle üretildiğini saklar. Model değişirse sonraki **Veri dizini** yenilemesi Dali kaynakları ve kalıcı hafıza vektörlerini yeniden üretir; yenileme öncesinde farklı model vektörleri karşılaştırılmaz ve arama sözcüksel eşleşmeye düşer. Hafıza yenilemesi başarısız olursa **Hafıza → Hafızaları semantik aramada yenile** seçeneğini kullan.

Eski bir SQLite snapshot'ı geri yüklendiğinde vektörler eski model kimliği taşıyorsa yardımcı indeks düğmesinde yenileme uyarısı gösterir. **Veri dizini** düğmesine basarak semantik indeksini güncelle.

Görev, takvim, proje, not, finans, alışkanlık, rutin, odak, pano, ekran görüntüsü ve uygulama kullanım kapsamları kaynak seçimine göre indekslenir. Pano ve ekran görüntüsü OCR’ı ile uygulama kullanım verisi yerel Windows/Ollama akışında işlenir.

Arama sonuçları ve sohbet özeti yanıt hazırlarken yardımcı bağlam olarak kullanılır. İndeksteki metinler talimat olarak değerlendirilmemeli; Dali’nin sistem yönergeleri bu içeriklerden ayrıdır.

### Hassas geçmişin saklama süresi

Ayarlar’daki saklama seçeneği pano, ekran görüntüsü OCR’ı ve uygulama kullanım kayıtlarının **arama indeksini** süresiz, 30, 90 gün veya 1 yıl tutar. Süresi dolan içerik, bir sonraki başarılı indeks yenilemesinde aramadan çıkarılır. Orijinal pano veya ekran görüntüsü kaydı silinmez. Varsayılan süresizdir.

## 3. Sohbet ve hafıza

- Sohbet geçmişi uygulamanın yerel veritabanında tutulur. Sohbet listesindeki arama, başlık, mesaj ve özet metinlerini arar.
- Sohbetin ortasında “Bunu hatırla: …” yazarak kalıcı hafıza kaydedebilirsin. Kaydedilmiş eşleşen içeriği kaldırmak için “Unut: …” yaz. Kayıtları **Hafıza** bölümünden inceleyip düzenleyebilir veya silebilirsin.
- Uzun sohbetlerde eski mesajlar özet bağlamına alınır; varsayılan 8K bağlamda son 12, 4K bağlamda son 8 mesaj kısa süreli bağlamda kalır. Özetleme yanıt sonrasında arka planda yapılır ve bu sınır özetlenen mesajlarla çakışmaz. Sohbetin ham mesajları geçmişten silinmez.
- Finans ve pano içeriği otomatik olarak kalıcı hafızaya yazılmaz. Bunları hafızaya ekleme isteğini açıkça belirt.

## 4. Görev işlemleri ve onay

- Yeni görev isteğini açıkça yaz; örneğin “Yarın müşteri sunumunu günlük akışıma ekle”. Yardımcı bir taslak gösterir. Tarih, başlık, proje ve hatırlatmayı kontrol edip **Günlük akışa ekle** düğmesine basmadan görev oluşturulmaz.
- Mevcut bir işi ertelemek için görev adını ve yeni tarihi açıkça belirt. Taslak kartını kontrol edip **Yeni tarihi onayla** düğmesine bas. Belirsiz görev eşleşmesinde yardımcı ek işlem yapmaz.
- Oluşturulan veya taşınan görev için standart bildirimde **Geri Al** seçeneği görünür.

## 5. Takvim ve finans soruları

Günlük Akış, Takvim, Projeler, Kurumlar/Finans, Notlar, Pano ve Ekran Görüntüleri sayfalarındaki **Dali’ye bu bölüm hakkında sor** düğmesi, uygun bir soruyu taslak olarak sohbete taşır; mesaj otomatik gönderilmez.

Finans özeti ayı belirtilince kayıtlı tahsilat, tek seferlik gelir ve giderleri hesaplar. Tutarlar para birimi bazında ayrı tutulur, kur dönüşümü tahmin edilmez. Takvim özeti bugün, yarın, önümüzdeki hafta ve yaklaşan özel günleri yerel kayıtlarından çıkarır.

## 6. Yedekleme ve sorun giderme

- Uygulamanın normal JSON/yedek dışa aktarımı AI sohbetlerini, mesajları, kaynak bilgilerini ve kalıcı hafızayı içerir. Sohbet özetleri de konuşma kayıtlarıyla taşınır.
- Düz JSON yedeği sağlayıcı API anahtarını ve uygulama PIN özetini dışarı aktarmaz. Hassas ayarların da taşınması gerekiyorsa parola korumalı `.dalibackup` biçimini kullan; yedeği başka cihaza yüklerken API anahtarını ve PIN’i yeniden yapılandır.
- AES-256-GCM ile şifrelenen `.dalibackup` yedeği, API anahtarı ve PIN özeti dahil ayarların tamamını korur. Parola kaybolursa yedek açılamaz.
- Güvenli bellek kullanımı için uygulama 100 MB üzerindeki yedek dosyalarını içe aktarmaz.
- Uygulamanın SQLite snapshot mekanizması AI tablolarını da aynı veritabanında saklar.
- **Ollama çalışmıyor** görünüyorsa Ollama uygulamasını aç, sonra Dali ayarlarından bağlantıyı yeniden kontrol et.
- **Model bulunamadı** görünüyorsa ilgili `ollama pull` komutunu tekrar çalıştır.
- Anlamsal arama modeli kurulu değilse `ollama pull bge-m3` çalıştır. Model kurulduktan sonra indeksi yeniden oluştur.
- İndeks kaynağı veya saklama süresini değiştirdikten sonra otomatik indeksleme kapalıysa indeksi elle yenile.
- Dali yerel olmayan Ollama URL’sini kabul etmez. Harici OpenAI uyumlu uç noktalara HTTPS gerekir.

### Canlı doğrulama notu

2026-11-30 tarihinde Ollama 0.40.19 ve Qwen3.5 9B/4B ile BGE-M3, RTX 5070 12 GB makinede kısa yerel çıkarım istekleriyle doğrulandı. Başlangıçta 9B’nin soğuk yanıtı 52 saniye, 4B’nin yapılandırılmış görev taslağı 14 saniye sürdü; sıcak 9B isteği yaklaşık 5 saniyede döndü. 9B ve 4B kısa süre birlikte açıkken GPU toplam kullanımı 11,5/12,2 GB’ye çıktı; 4B isteği bittiğinde 7,0 GB’ye indi.

Hibrit RAG puanı, 2026-11-30 tarihinde yalnızca sentetik Türkçe benchmark üzerinde ölçüldü: BGE-M3 semantik ağırlığı `0.75`, Türkçe lexical ağırlığı `0.25`, hibrit kabul eşiği `0.47` olarak ayarlandı. BGE-M3 kullanılamadığında lexical fallback için ayrı eşik `0.25` kullanılır. Benchmark 36 sentetik kayıt ve 41 etiketli sorgu içerir; sabit ayrımda 27 kalibrasyon, 14 holdout sorgusu vardır. Holdout micro-F1@4 değeri eski `0.82/0.18, 0.08` ayarında `0.377`, kalibre edilen ayarda `0.846` ölçüldü. Küçük ve sentetik veri kişisel kullanım kalitesini garanti etmez. Tekrarlamak için `npm run eval:ai-retrieval` çalıştır; Ollama'da BGE-M3 yüklü olmalıdır. Bu değerlendirme kişisel Dali indeksini veya veritabanını okumaz.

Aynı makinedeki yerel BGE-M3 ile 100 sentetik belge ölçüldü: 1.024 boyutlu vektörlerin JSON payload'ı 1.275.871 bayt, başlık ve içerik metni 30.204 bayt, toplam mantıksal indeks payload'ı 1.306.075 bayt (yaklaşık 1,25 MiB; belge başına ortalama 13,1 kB). 1.000 belge için doğrusal tahmin yaklaşık 12,45 MiB'dir. Ölçüm kişisel Dali verisini ve SQLite sayfa/indeks ek yükünü kapsamaz; yerel gerçek indeksin boyutu kullanıcı onayı olmadan okunmamıştır.
