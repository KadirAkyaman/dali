import { SpecialDay } from '../types/specialDay';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_special_days';

export class LocalSpecialDayRepository {
  getSpecialDays(): SpecialDay[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as SpecialDay[]) : [];
    } catch {
      return [];
    }
  }

  saveSpecialDays(days: SpecialDay[]): void {
    try {
      persistCollection('dali_special_days', days);
    } catch (err) {
      console.error('Özel günler kaydedilemedi:', err);
    }
  }

  createSpecialDay(data: Omit<SpecialDay, 'id' | 'created_at'>): SpecialDay {
    const days = this.getSpecialDays();
    const created: SpecialDay = {
      ...data,
      id: `sday-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    };
    this.saveSpecialDays([created, ...days]);
    return created;
  }

  importMany(
    items: Array<Omit<SpecialDay, 'id' | 'created_at'>>,
    deduplicate: boolean = true
  ): { addedCount: number; skippedCount: number } {
    const existing = this.getSpecialDays();
    const existingKeys = new Set(
      existing.map((d) => `${d.title.toLocaleLowerCase('tr-TR')}|${d.date.slice(5)}`)
    );

    const toInsert: SpecialDay[] = [];
    let skippedCount = 0;
    const nowIso = new Date().toISOString();

    items.forEach((item, idx) => {
      const key = `${item.title.toLocaleLowerCase('tr-TR')}|${item.date.slice(5)}`;
      if (deduplicate && existingKeys.has(key)) {
        skippedCount += 1;
        return;
      }
      existingKeys.add(key);
      toInsert.push({
        ...item,
        id: `sday-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        created_at: nowIso,
      });
    });

    if (toInsert.length > 0) {
      this.saveSpecialDays([...toInsert, ...existing]);
    }

    return { addedCount: toInsert.length, skippedCount };
  }

  updateSpecialDay(id: string, updates: Partial<SpecialDay>): SpecialDay {
    const days = this.getSpecialDays();
    const index = days.findIndex((d) => d.id === id);
    if (index === -1) throw new Error(`SpecialDay ${id} not found`);
    const updated = { ...days[index], ...updates };
    days[index] = updated;
    this.saveSpecialDays(days);
    return updated;
  }

  deleteSpecialDay(id: string): boolean {
    const days = this.getSpecialDays();
    const filtered = days.filter((d) => d.id !== id);
    if (filtered.length === days.length) return false;
    this.saveSpecialDays(filtered);
    return true;
  }
}

export const localSpecialDayRepository = new LocalSpecialDayRepository();
