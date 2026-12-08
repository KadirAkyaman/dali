import { WorkspacePack } from '../types/workspacePack';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_workspace_packs' as const;

export class LocalWorkspacePackRepository {
  getPacks(): WorkspacePack[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private savePacks(packs: WorkspacePack[]): void {
    persistCollection(STORAGE_KEY, packs);
  }

  getPackById(id: string): WorkspacePack | null {
    return this.getPacks().find((p) => p.id === id) || null;
  }

  getPacksForClient(clientId: string): WorkspacePack[] {
    return this.getPacks().filter((p) => p.client_id === clientId);
  }

  getPacksForProject(projectId: string, clientId?: string | null): WorkspacePack[] {
    const packs = this.getPacks();
    const direct = packs.filter((p) => p.project_id === projectId);
    const inherited = clientId
      ? packs.filter((p) => p.client_id === clientId && !p.project_id)
      : [];
    return [...direct, ...inherited];
  }

  getPackForProject(projectId: string, clientId?: string | null): WorkspacePack | null {
    const list = this.getPacksForProject(projectId, clientId);
    return list[0] || null;
  }

  getPackForClient(clientId: string): WorkspacePack | null {
    const packs = this.getPacks();
    return (
      packs.find((p) => p.client_id === clientId && !p.project_id) ||
      packs.find((p) => p.client_id === clientId) ||
      null
    );
  }

  upsertPack(
    data: Omit<WorkspacePack, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): WorkspacePack {
    const packs = this.getPacks();
    const now = new Date().toISOString();

    if (data.id) {
      const idx = packs.findIndex((p) => p.id === data.id);
      if (idx !== -1) {
        const updated: WorkspacePack = {
          ...packs[idx],
          ...data,
          id: packs[idx].id,
          created_at: packs[idx].created_at,
          updated_at: now,
        };
        packs[idx] = updated;
        this.savePacks(packs);
        return updated;
      }
    }

    const created: WorkspacePack = {
      ...data,
      id: data.id || `wpack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      launch_count: data.launch_count ?? 0,
      last_launched_at: data.last_launched_at ?? null,
      created_at: now,
      updated_at: now,
    };
    this.savePacks([created, ...packs]);
    return created;
  }

  duplicatePack(id: string): WorkspacePack | null {
    const src = this.getPackById(id);
    if (!src) return null;
    return this.upsertPack({
      name: `${src.name} (Kopya)`,
      description: src.description ?? null,
      color: src.color ?? null,
      project_id: src.project_id ?? null,
      client_id: src.client_id ?? null,
      default_browser: src.default_browser,
      default_profile_dir: src.default_profile_dir ?? null,
      default_profile_label: src.default_profile_label ?? null,
      items: src.items.map((item, idx) => ({
        ...item,
        id: `wpi-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
      auto_open_focus: src.auto_open_focus,
      launch_count: 0,
      last_launched_at: null,
    });
  }

  recordLaunch(id: string): WorkspacePack | null {
    const packs = this.getPacks();
    const idx = packs.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const updated: WorkspacePack = {
      ...packs[idx],
      launch_count: (packs[idx].launch_count || 0) + 1,
      last_launched_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    packs[idx] = updated;
    this.savePacks(packs);
    return updated;
  }

  deletePack(id: string): void {
    const next = this.getPacks().filter((p) => p.id !== id);
    this.savePacks(next);
  }
}

export const localWorkspacePackRepository = new LocalWorkspacePackRepository();
