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

  getPackForProject(projectId: string, clientId?: string | null): WorkspacePack | null {
    const packs = this.getPacks();
    const direct = packs.find((p) => p.project_id === projectId);
    if (direct) return direct;
    if (clientId) {
      return packs.find((p) => p.client_id === clientId && !p.project_id) || packs.find((p) => p.client_id === clientId) || null;
    }
    return null;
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
