import { persistCollection } from '../services/storageBridge';
import { InstitutionContent } from '../types/institutionContent';

const STORAGE_KEY = 'dali_institution_contents';

export class LocalInstitutionContentRepository {
  getAll(): InstitutionContent[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }

  saveAll(items: InstitutionContent[]): void {
    persistCollection('dali_institution_contents', items);
  }

  create(input: Omit<InstitutionContent, 'id' | 'created_at' | 'updated_at'>): InstitutionContent {
    const now = new Date().toISOString();
    const item = { ...input, id: `institution-content-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, created_at: now, updated_at: now };
    this.saveAll([item, ...this.getAll()]);
    return item;
  }

  createMany(inputs: Array<Omit<InstitutionContent, 'id' | 'created_at' | 'updated_at'>>): InstitutionContent[] {
    const now = new Date().toISOString();
    const items = inputs.map((input, index) => ({ ...input, id: `institution-content-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`, created_at: now, updated_at: now }));
    if (items.length) this.saveAll([...items, ...this.getAll()]);
    return items;
  }

  update(id: string, input: Partial<Omit<InstitutionContent, 'id' | 'created_at'>>): void {
    this.saveAll(this.getAll().map((item) => item.id === id ? { ...item, ...input, updated_at: new Date().toISOString() } : item));
  }

  delete(id: string): void { this.saveAll(this.getAll().filter((item) => item.id !== id)); }

  toggleCompleted(id: string): void {
    this.saveAll(this.getAll().map((item) => item.id === id
      ? { ...item, completed: !item.completed, updated_at: new Date().toISOString() }
      : item));
  }
}

export const localInstitutionContentRepository = new LocalInstitutionContentRepository();
