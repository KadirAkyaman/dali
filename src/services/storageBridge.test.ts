import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildLegacyMigrationPayload,
  hydrateFromFullState,
  initStorageBridge,
  persistCollection,
  resetStorageBridgeForTests,
  StorageTransport,
} from './storageBridge';

describe('storageBridge', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStorageBridgeForTests();
  });

  it('extracts all legacy dali_* collections from localStorage safely', () => {
    localStorage.setItem('dali_tasks', JSON.stringify([{ id: 't1', title: 'Görev 1', status: 'open' }]));
    localStorage.setItem('dali_clients', JSON.stringify([{ id: 'c1', name: 'Acme' }]));
    localStorage.setItem('dali_settings', JSON.stringify({ theme: 'midnight' }));
    localStorage.setItem('dali_notes_collection', '{broken-json');

    const payload = buildLegacyMigrationPayload();
    expect(payload.tasks).toHaveLength(1);
    expect(payload.clients).toHaveLength(1);
    expect(payload.settings).toEqual({ theme: 'midnight' });
    expect(payload.notes).toEqual([]);
  });

  it('migrates legacy localStorage once into SQLite transport when sqlite_migrated is false', async () => {
    localStorage.setItem('dali_tasks', JSON.stringify([{ id: 't1', title: 'Taşınan', status: 'open' }]));

    const migrateMock = vi.fn().mockResolvedValue(true);
    const getStateMock = vi
      .fn()
      .mockResolvedValueOnce({
        sqlite_migrated: false,
        tasks: [],
        events: [],
        recurrence_rules: [],
        projects: [],
        clients: [],
        expenses: [],
        incomes: [],
        notes: [],
        habits: [],
        routines: [],
        focus_sessions: [],
        settings: null,
      })
      .mockResolvedValueOnce({
        sqlite_migrated: true,
        tasks: [{ id: 't1', title: 'Taşınan', status: 'open' }],
        events: [],
        recurrence_rules: [],
        projects: [],
        clients: [],
        expenses: [],
        incomes: [],
        notes: [],
        habits: [],
        routines: [],
        focus_sessions: [],
        settings: null,
      });

    const transport: StorageTransport = {
      getState: getStateMock,
      saveCollection: vi.fn().mockResolvedValue(undefined),
      migrateLegacyJson: migrateMock,
    };

    const result = await initStorageBridge(transport);
    expect(result).toEqual({ mode: 'sqlite', migrated: true });
    expect(migrateMock).toHaveBeenCalledTimes(1);
    expect(migrateMock.mock.calls[0][0].tasks).toHaveLength(1);
  });

  it('hydrates localStorage from authoritative SQLite state when already migrated', async () => {
    localStorage.setItem('dali_tasks', JSON.stringify([{ id: 'stale', title: 'Eski' }]));

    const transport: StorageTransport = {
      getState: vi.fn().mockResolvedValue({
        sqlite_migrated: true,
        tasks: [{ id: 'sql-1', title: 'SQLite Görevi', status: 'open' }],
        events: [],
        recurrence_rules: [],
        projects: [],
        clients: [],
        expenses: [],
        incomes: [],
        notes: [],
        habits: [],
        routines: [],
        focus_sessions: [],
        settings: { theme: 'forest' },
      }),
      saveCollection: vi.fn().mockResolvedValue(undefined),
      migrateLegacyJson: vi.fn().mockResolvedValue(false),
    };

    const result = await initStorageBridge(transport);
    expect(result).toEqual({ mode: 'sqlite', migrated: false });
    expect(JSON.parse(localStorage.getItem('dali_tasks') || '[]')[0].id).toBe('sql-1');
    expect(JSON.parse(localStorage.getItem('dali_settings') || '{}').theme).toBe('forest');
  });

  it('persists collection writes to localStorage immediately and serializes SQLite saves', async () => {
    const saveCalls: Array<{ collection: string; payload: string }> = [];
    const transport: StorageTransport = {
      getState: vi.fn().mockResolvedValue({
        sqlite_migrated: true,
        tasks: [],
        events: [],
        recurrence_rules: [],
        projects: [],
        clients: [],
        expenses: [],
        incomes: [],
        notes: [],
        habits: [],
        routines: [],
        focus_sessions: [],
        settings: null,
      }),
      saveCollection: vi.fn().mockImplementation(async (collection, payload) => {
        saveCalls.push({ collection, payload });
      }),
      migrateLegacyJson: vi.fn().mockResolvedValue(false),
    };

    await initStorageBridge(transport);
    persistCollection('dali_projects', [{ id: 'p1', name: 'Dali' }]);
    persistCollection('dali_projects', [{ id: 'p1', name: 'Dali' }, { id: 'p2', name: 'Web' }]);

    // Synchronous localStorage update
    expect(JSON.parse(localStorage.getItem('dali_projects') || '[]')).toHaveLength(2);

    // Wait for microtask/promise queue flush
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 10));

    expect(saveCalls).toHaveLength(2);
    expect(saveCalls[0].collection).toBe('projects');
    expect(JSON.parse(saveCalls[1].payload)).toHaveLength(2);
  });

  it('hydrateFromFullState overwrites stale localStorage arrays when sqlite collections are empty (e.g. after snapshot restore)', () => {
    localStorage.setItem('dali_notes_collection', JSON.stringify([{ id: 'stale-note', title: 'Eski' }]));
    localStorage.setItem('dali_habits', JSON.stringify([{ id: 'stale-habit', title: 'Eski' }]));

    hydrateFromFullState({
      sqlite_migrated: true,
      tasks: [{ id: 'a1', title: 'Test', status: 'open' }],
      events: [],
      recurrence_rules: [],
      projects: [],
      clients: [],
      expenses: [],
      incomes: [],
      notes: [],
      habits: [],
      routines: [],
      focus_sessions: [],
      settings: null,
    });
    expect(JSON.parse(localStorage.getItem('dali_tasks') || '[]')).toHaveLength(1);
    expect(localStorage.getItem('dali_clients')).toBe('[]');
    expect(localStorage.getItem('dali_notes_collection')).toBe('[]');
    expect(localStorage.getItem('dali_habits')).toBe('[]');
  });
});
