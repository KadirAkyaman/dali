import { describe, it, expect } from 'vitest';
import { analyzeClipboardText, cleanPlainText, detectTable, extractEntities } from './smartPasteService';

describe('Smart Paste Analyzer & Converter', () => {
  it('HTML etiketlerini, akıllı tırnakları ve kırık satırları temiz düz metne çevirir', () => {
    const messy =
      '<p>Merhaba&nbsp;“Dali”   ekibi,&nbsp;bu   metin\u200B PDF dosyasından kopyalandığı için\nortadan bölünmüş durumda.</p>\n\n\n\n<p>İkinci paragraf.</p>';
    const res = cleanPlainText(messy);

    expect(res.changed).toBe(true);
    expect(res.text).toBe(
      'Merhaba "Dali" ekibi, bu metin PDF dosyasından kopyalandığı için ortadan bölünmüş durumda.\n\nİkinci paragraf.'
    );
  });

  it('Excel/sekme ayırıcılı tabloyu algılar ve liste, CSV, Excel-CSV ile Markdown üretir', () => {
    const tsv = 'Kurum\tHizmet\tTutar\nAcme A.Ş.\tSosyal Medya\t12.500 TL\nBeta Ltd.\tWeb Bakım\t8.000 TL';
    const table = detectTable(tsv);

    expect(table).not.toBeNull();
    expect(table?.rowCount).toBe(3);
    expect(table?.colCount).toBe(3);
    expect(table?.hasHeader).toBe(true);
    expect(table?.asBulletList).toContain('- Kurum: Acme A.Ş. · Hizmet: Sosyal Medya · Tutar: 12.500 TL');
    expect(table?.asCsv).toContain('Acme A.Ş.,Sosyal Medya,12.500 TL');
    expect(table?.asExcelCsv).toContain('Acme A.Ş.;Sosyal Medya;12.500 TL');
    expect(table?.asMarkdown).toContain('| --- | --- | --- |');
  });

  it('metin içindeki linkleri, telefonları, e-postaları, IBAN ve tutarları ayıklayıp toplamını hesaplar', () => {
    const sample = `
      Portal: https://portal.kurum.gov.tr/giris ve www.ornek.com.tr.
      Yetkili: +90 532 123 45 67 / 0(212) 555 44 33 - info@kurum.com
      IBAN: TR33 0006 1005 1978 6457 8413 26
      Ocak faturası 12.500,50 TL, Şubat bakiyesi ₺2.499,50 ve ek yazılım lisansı $120.
    `;
    const entities = extractEntities(sample);

    expect(entities.urls).toEqual(['https://portal.kurum.gov.tr/giris', 'https://www.ornek.com.tr']);
    expect(entities.phones.length).toBe(2);
    expect(entities.emails).toEqual(['info@kurum.com']);
    expect(entities.ibans).toEqual(['TR33 0006 1005 1978 6457 8413 26']);
    expect(entities.amounts.length).toBe(3);

    const tryTotal = entities.amountTotals.find((t) => t.currency === 'TRY');
    const usdTotal = entities.amountTotals.find((t) => t.currency === 'USD');
    expect(tryTotal?.total).toBeCloseTo(15000, 2);
    expect(usdTotal?.total).toBeCloseTo(120, 2);
  });

  it('analyzeClipboardText düz sade metinde gereksiz akıllı aksiyon üretmez', () => {
    const res = analyzeClipboardText('Basit kısa not');
    expect(res.needsCleaning).toBe(false);
    expect(res.table).toBeNull();
    expect(res.hasSmartActions).toBe(false);
  });
});
