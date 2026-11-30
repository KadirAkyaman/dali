import { beforeEach, describe, expect, it } from 'vitest';
import { localReceivableRepository } from './localReceivableRepository';

describe('localReceivableRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('bekleyen alacakları aydan bağımsız gösterir, alındı olanları bir sonraki ayda gizler', () => {
    const r1 = localReceivableRepository.create({
      description: 'X Kurumu Danışmanlık',
      amount: 15000,
      currency: 'TRY',
      due_date: '2026-11-25',
    });
    const r2 = localReceivableRepository.create({
      description: 'Y Projesi Kalan',
      amount: 8000,
      currency: 'TRY',
      due_date: '2026-12-05',
    });

    // Kasım'da ikisi de görünür
    expect(localReceivableRepository.getVisibleForMonth('2026-11').length).toBe(2);

    // r1 Kasım'da alındı işaretlenir
    localReceivableRepository.markReceived(r1.id, '2026-11-30');

    // Kasım'da r1 (Alındı) ve r2 (Bekleniyor) hâlâ görünür
    expect(localReceivableRepository.getVisibleForMonth('2026-11').length).toBe(2);

    // Aralık'ta r1 (Kasım'da alındı) GİZLENİR, sadece bekleyen r2 görünür
    const dec = localReceivableRepository.getVisibleForMonth('2026-12');
    expect(dec.length).toBe(1);
    expect(dec[0].id).toBe(r2.id);

    // Vade uyarısı: 2026-12-05 tarihinde r2 uyarıya düşer, r1 zaten alındığı için düşmez
    const alerts = localReceivableRepository.getDueAlerts('2026-12-05');
    expect(alerts.length).toBe(1);
    expect(alerts[0].id).toBe(r2.id);
  });
});
