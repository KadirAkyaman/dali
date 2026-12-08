import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { enable as autostartEnable, disable as autostartDisable, isEnabled as autostartIsEnabled } from '@tauri-apps/plugin-autostart';

export type StorageCollectionKey =
  | 'dali_tasks'
  | 'dali_task_events'
  | 'dali_recurrence_rules'
  | 'dali_projects'
  | 'dali_clients'
  | 'dali_institution_contents'
  | 'dali_expenses'
  | 'dali_one_time_incomes'
  | 'dali_notes_collection'
  | 'dali_habits'
  | 'dali_weekly_routines'
  | 'dali_monthly_routines'
  | 'dali_receivables'
  | 'dali_workspace_packs'
  | 'dali_focus_session_records'
  | 'dali_special_days'
  | 'dali_settings';

const COLLECTION_NAME_MAP: Record<StorageCollectionKey, string> = {
  dali_tasks: 'tasks',
  dali_task_events: 'events',
  dali_recurrence_rules: 'recurrence_rules',
  dali_projects: 'projects',
  dali_clients: 'clients',
  dali_institution_contents: 'institution_contents',
  dali_expenses: 'expenses',
  dali_one_time_incomes: 'incomes',
  dali_notes_collection: 'notes',
  dali_habits: 'habits',
  dali_weekly_routines: 'routines',
  dali_monthly_routines: 'monthly_routines',
  dali_receivables: 'receivables',
  dali_workspace_packs: 'workspace_packs',
  dali_focus_session_records: 'focus_sessions',
  dali_special_days: 'special_days',
  dali_settings: 'settings',
};

export interface DbFullState {
  sqlite_migrated: boolean;
  tasks: unknown[];
  events: unknown[];
  recurrence_rules: unknown[];
  projects: unknown[];
  clients: unknown[];
  institution_contents?: unknown[];
  expenses: unknown[];
  incomes: unknown[];
  notes: unknown[];
  habits: unknown[];
  routines: unknown[];
  monthly_routines?: unknown[];
  receivables?: unknown[];
  workspace_packs?: unknown[];
  focus_sessions: unknown[];
  special_days?: unknown[];
  settings: Record<string, unknown> | null;
}

export interface SnapshotInfo {
  filename: string;
  created_at: string;
  size_bytes: number;
}

export interface StorageTransport {
  getState: () => Promise<DbFullState>;
  saveCollection: (collection: string, payloadJson: string) => Promise<void>;
  migrateLegacyJson: (payload: Record<string, unknown>) => Promise<boolean>;
}

const tauriTransport: StorageTransport = {
  getState: () => invoke<DbFullState>('db_get_state'),
  saveCollection: (collection, payloadJson) =>
    invoke<void>('db_save_collection', { collection, payloadJson }),
  migrateLegacyJson: (payload) => invoke<boolean>('db_migrate_legacy_json', { payload }),
};

let activeTransport: StorageTransport | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let isHydrating = false;

export function resetStorageBridgeForTests(): void {
  activeTransport = null;
  writeQueue = Promise.resolve();
  isHydrating = false;
}

function safeReadJsonArray(storageKey: string): unknown[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeReadJsonObject(storageKey: string): Record<string, unknown> | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function buildLegacyMigrationPayload(): Record<string, unknown> {
  return {
    tasks: safeReadJsonArray('dali_tasks'),
    events: safeReadJsonArray('dali_task_events'),
    recurrence_rules: safeReadJsonArray('dali_recurrence_rules'),
    projects: safeReadJsonArray('dali_projects'),
    clients: safeReadJsonArray('dali_clients'),
    institution_contents: safeReadJsonArray('dali_institution_contents'),
    expenses: safeReadJsonArray('dali_expenses'),
    incomes: safeReadJsonArray('dali_one_time_incomes'),
    notes: safeReadJsonArray('dali_notes_collection'),
    habits: safeReadJsonArray('dali_habits'),
    routines: safeReadJsonArray('dali_weekly_routines'),
    monthly_routines: safeReadJsonArray('dali_monthly_routines'),
    receivables: safeReadJsonArray('dali_receivables'),
    workspace_packs: safeReadJsonArray('dali_workspace_packs'),
    focus_sessions: safeReadJsonArray('dali_focus_session_records'),
    special_days: safeReadJsonArray('dali_special_days'),
    settings: safeReadJsonObject('dali_settings'),
  };
}

export function hydrateFromFullState(state: DbFullState): void {
  if (typeof localStorage === 'undefined') return;
  isHydrating = true;
  try {
    localStorage.setItem('dali_tasks', JSON.stringify(state.tasks || []));
    localStorage.setItem('dali_task_events', JSON.stringify(state.events || []));
    localStorage.setItem('dali_recurrence_rules', JSON.stringify(state.recurrence_rules || []));
    localStorage.setItem('dali_projects', JSON.stringify(state.projects || []));
    localStorage.setItem('dali_clients', JSON.stringify(state.clients || []));
    localStorage.setItem('dali_institution_contents', JSON.stringify(state.institution_contents || []));
    localStorage.setItem('dali_expenses', JSON.stringify(state.expenses || []));
    localStorage.setItem('dali_one_time_incomes', JSON.stringify(state.incomes || []));
    localStorage.setItem('dali_notes_collection', JSON.stringify(state.notes || []));
    localStorage.setItem('dali_habits', JSON.stringify(state.habits || []));
    localStorage.setItem('dali_weekly_routines', JSON.stringify(state.routines || []));
    const localMonthly = safeReadJsonArray('dali_monthly_routines');
    if (Array.isArray(state.monthly_routines) && state.monthly_routines.length > 0) {
      localStorage.setItem('dali_monthly_routines', JSON.stringify(state.monthly_routines));
    } else if (localMonthly.length > 0 && activeTransport) {
      void activeTransport.saveCollection('monthly_routines', JSON.stringify(localMonthly)).catch(() => {});
    }
    const localReceivables = safeReadJsonArray('dali_receivables');
    if (Array.isArray(state.receivables) && state.receivables.length > 0) {
      localStorage.setItem('dali_receivables', JSON.stringify(state.receivables));
    } else if (localReceivables.length > 0 && activeTransport) {
      void activeTransport.saveCollection('receivables', JSON.stringify(localReceivables)).catch(() => {});
    }
    const localPacks = safeReadJsonArray('dali_workspace_packs');
    if (Array.isArray(state.workspace_packs) && state.workspace_packs.length > 0) {
      localStorage.setItem('dali_workspace_packs', JSON.stringify(state.workspace_packs));
    } else if (localPacks.length > 0 && activeTransport) {
      void activeTransport.saveCollection('workspace_packs', JSON.stringify(localPacks)).catch(() => {});
    }
    localStorage.setItem('dali_focus_session_records', JSON.stringify(state.focus_sessions || []));
    if (Array.isArray(state.special_days)) {
      localStorage.setItem('dali_special_days', JSON.stringify(state.special_days));
    }
    if (state.settings && typeof state.settings === 'object') {
      localStorage.setItem('dali_settings', JSON.stringify(state.settings));
    }
  } finally {
    isHydrating = false;
  }
}

export async function initStorageBridge(
  transportOverride?: StorageTransport
): Promise<{ mode: 'sqlite' | 'localStorage'; migrated: boolean }> {
  const transport = transportOverride ?? (isTauri() ? tauriTransport : null);
  if (!transport) {
    activeTransport = null;
    return { mode: 'localStorage', migrated: false };
  }

  activeTransport = transport;

  try {
    let state = await transport.getState();
    let migrated = false;

    if (!state.sqlite_migrated) {
      const payload = buildLegacyMigrationPayload();
      migrated = await transport.migrateLegacyJson(payload);
      if (migrated) {
        state = await transport.getState();
      }
    }

    if (state.sqlite_migrated) {
      hydrateFromFullState(state);
    }

    return { mode: 'sqlite', migrated };
  } catch (err) {
    console.warn('SQLite köprüsü başlatılamadı, localStorage ile devam ediliyor:', err);
    return { mode: 'localStorage', migrated: false };
  }
}

export function persistCollection(storageKey: StorageCollectionKey, data: unknown): void {
  const serialized = JSON.stringify(data);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(storageKey, serialized);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:collection-persisted', { detail: { storageKey } }));
  }

  if (isHydrating || !activeTransport) {
    return;
  }

  const transport = activeTransport;
  const collection = COLLECTION_NAME_MAP[storageKey];
  writeQueue = writeQueue
    .then(() => transport.saveCollection(collection, serialized))
    .catch((err) => {
      console.error(`SQLite yazma hatası (${collection}):`, err);
    });
}

export async function flushPendingWrites(): Promise<void> {
  await writeQueue;
}

export async function createDbSnapshot(): Promise<SnapshotInfo | null> {
  if (!isTauri()) return null;
  return invoke<SnapshotInfo | null>('db_create_snapshot');
}

export async function listDbSnapshots(): Promise<SnapshotInfo[]> {
  if (!isTauri()) return [];
  return invoke<SnapshotInfo[]>('db_list_snapshots');
}

export async function restoreDbSnapshot(filename: string): Promise<void> {
  if (!isTauri()) return;
  const state = await invoke<DbFullState>('db_restore_snapshot', { filename });
  hydrateFromFullState(state);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('dali:ai-storage-restored'));
}

export async function syncAutostartSetting(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  try {
    if (enabled) {
      await autostartEnable();
    } else {
      await autostartDisable();
    }
    return await autostartIsEnabled();
  } catch {
    return invoke<boolean>('autostart_set', { enabled });
  }
}

export async function getAutostartEnabled(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await autostartIsEnabled();
  } catch {
    return invoke<boolean>('autostart_is_enabled');
  }
}

export async function subscribeToExternalDataChanges(
  onExternalUpdate: (collection: string) => void
): Promise<() => void> {
  if (!isTauri()) return () => {};
  let currentLabel = 'main';
  try {
    const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    currentLabel = getCurrentWebviewWindow().label;
  } catch {
    // fallback label
  }

  const unlisten = await listen<{ collection?: string; origin?: string } | string>(
    'dali://data-changed',
    async (event) => {
      const payload = event.payload;
      const origin = typeof payload === 'object' && payload ? payload.origin : undefined;
      const collection =
        typeof payload === 'string'
          ? payload
          : payload?.collection || 'all';
      if (origin && origin === currentLabel) return;

      try {
        const state = await tauriTransport.getState();
        hydrateFromFullState(state);
        onExternalUpdate(collection);
      } catch (err) {
        console.warn('Dış pencere senkronizasyon hatası:', err);
      }
    }
  );
  return unlisten;
}
