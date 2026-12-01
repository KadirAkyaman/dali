import { describe, it, expect } from 'vitest';
import { slugifyTurkishFilename, formatBytes, computeReductionPercent } from './imageSlug';

describe('ImageTools Slug & Formatting', () => {
  it('Türkçe karakterleri İngilizceye çevirir ve boşlukları tire yapar', () => {
    expect(slugifyTurkishFilename('İstanbul Boğazı Gün Batımı Fotoğrafı')).toBe(
      'istanbul-bogazi-gun-batimi-fotografi'
    );
    expect(slugifyTurkishFilename('Çalışma Şeması 2026 Üçüncü')).toBe(
      'calisma-semasi-2026-ucuncu'
    );
    expect(slugifyTurkishFilename('   Çok   Fazla   Boşluk!!   ')).toBe('cok-fazla-bosluk');
    expect(slugifyTurkishFilename('')).toBe('gorsel');
  });

  it('dosya boyutunu okunabilir biçimde formatlar', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1048576)).toBe('1.00 MB');
  });

  it('küçülme yüzdesini doğru hesaplar', () => {
    expect(computeReductionPercent(1000, 200)).toBe(80);
    expect(computeReductionPercent(0, 100)).toBe(0);
  });
});
