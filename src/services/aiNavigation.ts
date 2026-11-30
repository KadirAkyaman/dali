import { ActiveTab } from '../components/layout/Sidebar';

export function contextualAssistantPrompt(tab: ActiveTab, selectedDate: string): string | null {
  switch (tab) {
    case 'today':
      return `Günlük akışımda ${selectedDate} tarihinde neler var? Önceliklerimi kısaca özetle.`;
    case 'calendar':
      return 'Takvimimdeki yaklaşan görevleri ve özel günleri özetle.';
    case 'projects':
      return 'Projelerimdeki güncel durumu, yaklaşan işleri ve dikkat etmem gerekenleri özetle.';
    case 'clients':
      return 'Bu ay kurum tahsilatlarımı, tek seferlik gelirlerimi ve giderlerimi özetle.';
    case 'notes':
      return 'Notlarımda öne çıkan konuları ve takip etmem gereken işleri bul.';
    case 'clipboard':
      return 'Pano geçmişimdeki metin ve görsellerde arayabileceğim son içerikleri özetle.';
    case 'captures':
      return 'Kaydettiğim ekran görüntülerinde hangi içerikler var? OCR ile bulunan yazılardan özet çıkar.';
    default:
      return null;
  }
}
