# Dali AI ajanı yol haritası

Amaç: Dali'deki çalışma verilerini kullanıcı izinlerine göre okuyabilen, kaynaklarını açıkça gösteren, gerektiğinde netleştiren ve tüm yazma işlemlerini kullanıcı onayına sunan yerel çalışma yardımcısı. Finans ve takvim hesapları uygulama kodunda yapılır; dil modeli doğruluk garantisi vermez.

## Aşama 1 — Güvenilir temel

- [x] Asistanı kendi dikey kaydırma alanı olan ayrı sayfaya taşı.
- [x] Sohbet içi AI ayar penceresini ekle.
- [x] Tamamlanan/açık görevleri ve ileri tarih sorgularını deterministik yanıtla.
- [x] Proje, görev ve alt görev oluşturma taslağını kullanıcı onayıyla uygula; kısmi proje hatasında geri al.
- [x] Selamlaşmayı tekrarlama ve kısa sohbet bağlamını koruma talimatı ekle.
- [x] Türkçe tarih, takip sorusu ve araç argümanı için odaklı fixture testleri ekle.
- [x] Yanıtları kaynaklı kayıt, uygulama hesabı ve desteklenmeyen yanıt olarak ayırıp UI'da göster.

## Aşama 2 — Arama ve hafıza

- [x] Not, görev, finans, rutin, odak, pano ve ekran görüntülerini yerel RAG indeksinde ara.
- [x] Sohbet mesajlarını arama sonuçlarında göster ve eşleşen mesaja atla.
- [x] OCR/indeks durumunu kaynak bazında göster; boş indeks için yenileme ve otomatik ilk indeksleme yap.
- [x] Kaynak izinleri kapalıyken ilgili kişisel kayıtları aramaya dahil etme.
- [x] Konuşma özeti ve kalıcı hafızayı arayüzde ayırt et; kaynak durumunu belirt.
- [x] Sentetik Türkçe sorgu/veri setinde hibrit aramayı ölç ve ağırlıkları eşik üstü sonuca göre ayarla.

## Aşama 3 — Finans ajanı

- [x] Tüm dönemlerde kurum tahsilat bakiyesi ve bağımsız alacakları bul.
- [x] Gelir, gider, alacak ve kurum taksiti için düzenlenebilir onay kartları ekle.
- [x] Kısmi kurum ödemesini, tarihini ve dönemini kaydet; kayda göre geri alma sun.
- [x] Aylık/yıllık özeti ve kur ayarına göre baz para birimi toplamlarını göster.
- [x] Para birimlerini ayrı tut; geçersiz/eksik finans ayarlarında güvenli varsayılan kullan.

## Aşama 4 — Görev, rutin ve çalışma koçu

- [x] Tekrarlanan görev oluşturma taslağı ve onay/geri alma akışını ekle.
- [x] Aylık rutin aralığını uygula; haftanın belirli günlerinde anlamsız aralık alanını gizle.
- [x] Odak oturumları ve uygulama süresi günlüğünden haftalık örüntü çıkar.
- [x] Kullanıcının belirlediği eşik ve uygulama adlarına göre yargılamayan uyarılar ver.
- [x] Erteleme ve yaklaşan görev yükünü ayarlanabilir eşikle kanıta dayalı özetle.

## Aşama 5 — Güvenli araç kullanımı ve dayanıklılık

- [x] Yazma araçlarını türlendirilmiş, doğrulanan taslaklarla sınırla; model serbest SQL/komut çalıştırmaz.
- [x] Yazma işleminden önce kapsamı ve alanları kullanıcıya göster; açık onay iste.
- [x] Kaynak izinlerini tek ayar kümesinde yönet ve arama sırasında uygula.
- [x] Çift gönderim kilidi, doğrulama, hata/iptal geri bildirimi ve geri alma akışları ekle.
- [x] Kullanıcı geri bildirimini mesaj metnini kaydetmeden yerel olarak sakla.
- [x] Model sağlayıcısı, model adı ve yerel/uzak veri aktarım durumunu sohbet başlığında sürekli göster.

## Aşama 6 — Model ve kalite değerlendirmesi

- [x] 4B hızlı ve 9B düşünme modlarını aynı sentetik Türkçe görev setinde kıyasla.
- [x] Kişisel kayıt okumayan sentetik retrieval değerlendirme veri seti hazırla.
- [x] Hibrit erişim başarımı, doğruluk ve gecikmeyi ölç; sonuçları `docs/AI_RETRIEVAL_EVALUATION_2026-11-30.md` içinde kaydet.
- [ ] Model araç argümanları ve yanıt desteği için kabul eşiği koyup eşik altı yazma araçlarını kapat.
- [x] Yanlış cevap bildirimi için yerel geri bildirim düğmesi ekle.

## Sıradaki işler

1. Model başarısına dayalı araç kapısı ve ayrıntılı uçtan uca AI senaryolarını eklemek.
2. Test ve kullanıcı kabulünden sonra yol haritasını kullanım verisi ve gerçek geri bildirimle daraltmak.

> Değerlendirme ve testler gerçek kişisel kayıtları kullanmaz. Model çıktıları olasılıksaldır; finans ve takvim sonuçları uygulama tarafında doğrulanır, kayıt değiştiren her eylem kullanıcı onayı ister.
