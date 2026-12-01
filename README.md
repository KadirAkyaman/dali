<div align="center">
  <img src="src/assets/brand/dali-icon.png" alt="Dali maskot ikonu" width="112" />
  <br />
  <img src="src/assets/brand/dali-siyah.png" alt="Dali" width="190" />

  <h1>Dali</h1>
  <p><strong>Gününü planla. İşlerini takip et. Çalışma alanını tek yerde tut.</strong></p>

  <p>
    <a href="https://github.com/KadirAkyaman/dali/releases/latest">Son sürümü indir</a>
    ·
    <a href="docs/ai-assistant.md">Yerel AI kurulum rehberi</a>
  </p>
</div>

---

Dali; günlük görevleri, takvimi, projeleri, kurum işlerini ve kişisel finansı tek bir masaüstü uygulamasında yönetmek için geliştirilmiş yerel öncelikli bir çalışma alanıdır. Amaç; dağınık yapılacaklar ve iş kayıtları arasında geçiş yapmak yerine, planlamadan takibe kadar günlük çalışma düzenini tek yerden sürdürebilmektir.

Uygulama Windows için **Tauri** ile paketlenir. Temel kayıtlar cihazda saklanır. İsteğe bağlı Dali Yardımcı; yerel Ollama modelleriyle sohbet edebilir, seçilen Dali kayıtlarında arama yapabilir ve kaynaklarını yanıtlarında gösterebilir.

## Neler yapabilirsin?

- **Planlama:** Günlük akışı, bekleme havuzunu, haftalık planı, takvimi, özel günleri ve tekrarlanan görevleri yönet.
- **Projeler ve çalışma alanı:** Projeleri takip et; notları, odak oturumlarını ve süre günlüğünü aynı yerde tut.
- **Kurumlar ve içerik takvimi:** Kurum profillerini, teslim edilecek içerikleri ve tarihli prompt veya üretim notlarını yönet. Kurum işleri takvim ve günlük akışla birlikte görünür.
- **Finans:** Kurum ödemelerini ve alacakları izle; aylık gelir ve giderleri, kategorileri ve tek seferlik ödemeleri kaydet.
- **Kayıtlarına ulaş:** Pano geçmişini ve ekran yakalamalarını sakla; ekran görüntülerinde OCR ile aranabilir metin oluştur.
- **Dali Yardımcı (isteğe bağlı):** Sohbet geçmişi ve hafıza kullan; ayarlarda izin verdiğin görev, takvim, proje, finans, not, pano ve diğer kaynaklarda arama yap. Desteklenen işlemlerde değişiklikleri uygulamadan önce onayına sun.
- **Kişiselleştirme ve veri güvenliği:** Temalar, mini pencere, bildirimler, yedekleme, SQLite snapshotları ve isteğe bağlı PIN kilidi.

## İndir ve kur

Windows kurulum dosyasını [GitHub Releases](https://github.com/KadirAkyaman/dali/releases/latest) sayfasından indir. Yeni sürümler uygulama içindeki güncelleme kontrolüyle de alınabilir.

### Dali Yardımcı’yı kullanma

Yapay zeka yardımcısı isteğe bağlıdır ve varsayılan olarak etkin olmayabilir. Yerel kullanım için Ollama’yı kurup sohbet ve embedding modellerini indirmen, ardından Dali ayarlarından yardımcısını etkinleştirmen gerekir. Kurulum, model seçimi, kaynak izinleri ve RAG hakkında ayrıntılar için [AI kurulum rehberine](docs/ai-assistant.md) bak.

Yerel Ollama kullanıldığında sohbet ve arama cihazındaki yerel servise gider. OpenAI uyumlu harici bir sağlayıcı seçersen sohbet ve etkinleştirdiğin kaynaklardan alınan ilgili içerik seçilen sağlayıcıya gönderilebilir; hassas kaynakları Dali ayarlarından kapatabilirsin. Yerel AI ve kaynak araması için Dali Yardımcı sayfasındaki **Veri dizini** arka planda yenilenebilir; ayrıntılar rehberde açıklanır.

## Geliştirme

Gereksinimler: Node.js, npm ve Windows masaüstü paketini oluşturmak için Rust ile Tauri’nin Windows bağımlılıkları.

```powershell
npm install
npm run tauri dev
```

Üretim arayüzünü derlemek için:

```powershell
npm run build
```

Windows kurulum ve otomatik güncelleme paketleri, proje sürümleme iş akışındaki release scriptiyle oluşturulur.

## Proje durumu

Dali geliştirilmeye devam ediyor. AI yanıtları bir doğruluk garantisi değildir; özellikle finansal veya planlama kararlarında uygulamadaki asıl kayıtları kontrol et. Özellik istekleri ve hata bildirimleri için GitHub [Issues](https://github.com/KadirAkyaman/dali/issues) sayfasını kullanabilirsin.
