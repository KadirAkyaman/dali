import { CreateReceivableDTO, Receivable } from '../types/receivable';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_receivables';

function readAll(): Receivable[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(items: Receivable[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    persistCollection(STORAGE_KEY, items);
    window.dispatchEvent(new CustomEvent('dali:receivables-changed'));
  } catch {
    // ignore
  }
}

export const localReceivableRepository = {
  getAll(): Receivable[] {
    return readAll().sort((a, b) => a.due_date.localeCompare(b.due_date));
  },

  /**
   * Pending receivables are shown regardless of month.
   * Received receivables are shown ONLY in the month they were marked received;
   * they automatically hide in subsequent months.
   */
  getVisibleForMonth(currentMonthKey: string): Receivable[] {
    return this.getAll().filter((item) => {
      if (item.status === 'pending') return true;
      return item.received_month === currentMonthKey;
    });
  },

  getDueAlerts(todayStr: string): Receivable[] {
    return this.getAll().filter(
      (item) => item.status === 'pending' && item.due_date <= todayStr
    );
  },

  create(dto: CreateReceivableDTO): Receivable {
    const now = new Date().toISOString();
    const item: Receivable = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: dto.description.trim(),
      amount: Number(dto.amount) || 0,
      currency: dto.currency || 'TRY',
      due_date: dto.due_date,
      status: 'pending',
      received_date: null,
      received_month: null,
      created_at: now,
      updated_at: now,
    };
    const next = [item, ...readAll()];
    writeAll(next);
    return item;
  },

  update(id: string, updates: Partial<CreateReceivableDTO>): void {
    const now = new Date().toISOString();
    const next = readAll().map((item) =>
      item.id === id
        ? {
            ...item,
            description:
              updates.description !== undefined
                ? updates.description.trim()
                : item.description,
            amount:
              updates.amount !== undefined ? Number(updates.amount) || 0 : item.amount,
            currency: updates.currency || item.currency,
            due_date: updates.due_date || item.due_date,
            updated_at: now,
          }
        : item
    );
    writeAll(next);
  },

  markReceived(id: string, todayStr: string): void {
    const now = new Date().toISOString();
    const monthKey = todayStr.slice(0, 7);
    const next = readAll().map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'received' as const,
            received_date: todayStr,
            received_month: monthKey,
            updated_at: now,
          }
        : item
    );
    writeAll(next);
  },

  markPending(id: string): void {
    const now = new Date().toISOString();
    const next = readAll().map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'pending' as const,
            received_date: null,
            received_month: null,
            updated_at: now,
          }
        : item
    );
    writeAll(next);
  },

  remove(id: string): void {
    const next = readAll().filter((item) => item.id !== id);
    writeAll(next);
  },
};
