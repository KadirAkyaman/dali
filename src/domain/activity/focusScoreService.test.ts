import { describe, it, expect } from 'vitest';
import {
  computeDailyFocusScore,
  getDefaultAppCategory,
  resolveAppCategory,
} from './focusScoreService';

describe('Focus Score Service', () => {
  it('varsayılan uygulama kategorilerini doğru tahmin eder', () => {
    expect(getDefaultAppCategory('Code.exe', 'Visual Studio Code')).toBe('productive');
    expect(getDefaultAppCategory('EXCEL.EXE', 'Microsoft Excel')).toBe('productive');
    expect(getDefaultAppCategory('chrome.exe', 'Google Chrome')).toBe('neutral');
    expect(getDefaultAppCategory('Discord.exe', 'Discord')).toBe('distracting');
    expect(getDefaultAppCategory('steam.exe', 'Steam')).toBe('distracting');
  });

  it('kullanıcı özel kategorisini varsayılanın önüne alır', () => {
    expect(resolveAppCategory('chrome.exe', 'Google Chrome', { chrome: 'productive' })).toBe(
      'productive'
    );
  });

  it('günlük odak skorunu ve dağılım yüzdelerini doğru hesaplar', () => {
    const result = computeDailyFocusScore([
      { app_name: 'Code.exe', display_name: 'VS Code', seconds: 3600 },
      { app_name: 'chrome.exe', display_name: 'Chrome', seconds: 1200 },
      { app_name: 'Discord.exe', display_name: 'Discord', seconds: 600 },
    ]);

    // (3600*1 + 1200*0.5) / 5400 = 4200 / 5400 = 78%
    expect(result.score).toBe(78);
    expect(result.grade).toBe('Güçlü Odak');
    expect(result.tone).toBe('good');
    expect(result.topProductive?.display_name).toBe('VS Code');
    expect(result.topDistraction?.display_name).toBe('Discord');
  });

  it('boş veri için güvenli 0 skoru döndürür', () => {
    const empty = computeDailyFocusScore([]);
    expect(empty.score).toBe(0);
    expect(empty.totalSeconds).toBe(0);
  });
});
