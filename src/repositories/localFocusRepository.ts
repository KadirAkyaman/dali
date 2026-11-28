import { FocusSession } from '../types/focus';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_focus_session_records';
const LEGACY_KEYS = ['dali_pomodoro_sessions', 'dali_focus_sessions'] as const;
const MIGRATED_KEY = 'dali_focus_sessions_migrated';

export class LocalFocusRepository {
  private migrateLegacyCountsIfNeeded(existing: FocusSession[]): FocusSession[] {
    if (typeof localStorage === 'undefined') return existing;
    if (localStorage.getItem(MIGRATED_KEY) === 'true') return existing;

    let maxLegacyCount = 0;
    for (const key of LEGACY_KEYS) {
      const raw = localStorage.getItem(key);
      const parsed = raw ? parseInt(raw, 10) : 0;
      if (Number.isFinite(parsed) && parsed > maxLegacyCount) {
        maxLegacyCount = parsed;
      }
    }

    if (maxLegacyCount > 0 && existing.length === 0) {
      const nowIso = new Date().toISOString();
      const migrated: FocusSession[] = Array.from({ length: maxLegacyCount }, (_, idx) => ({
        id: `legacy-focus-${Date.now()}-${idx}`,
        task_id: null,
        project_id: null,
        client_id: null,
        mode: 'focus',
        duration_minutes: 25,
        started_at: nowIso,
        completed_at: nowIso,
        billable: false,
        billed_month: null,
      }));
      this.saveSessions(migrated);
      localStorage.setItem(MIGRATED_KEY, 'true');
      return migrated;
    }

    localStorage.setItem(MIGRATED_KEY, 'true');
    return existing;
  }

  getSessions(): FocusSession[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(parsed) ? (parsed as FocusSession[]) : [];
      return this.migrateLegacyCountsIfNeeded(list);
    } catch {
      return [];
    }
  }

  saveSessions(sessions: FocusSession[]): void {
    try {
      persistCollection('dali_focus_session_records', sessions);
    } catch (err) {
      console.error('Odak seansları kaydedilemedi:', err);
    }
  }

  addSession(session: Omit<FocusSession, 'id'>): FocusSession {
    const sessions = this.getSessions();
    const created: FocusSession = {
      ...session,
      id: `focus-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    const next = [created, ...sessions];
    this.saveSessions(next);
    return created;
  }

  updateSession(id: string, updates: Partial<FocusSession>): FocusSession | null {
    const sessions = this.getSessions();
    const idx = sessions.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const updated = { ...sessions[idx], ...updates };
    sessions[idx] = updated;
    this.saveSessions(sessions);
    return updated;
  }

  getFocusSessions(): FocusSession[] {
    return this.getSessions().filter((s) => s.mode === 'focus');
  }

  getTotalFocusMinutes(): number {
    return this.getFocusSessions().reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
  }
}

export const localFocusRepository = new LocalFocusRepository();
