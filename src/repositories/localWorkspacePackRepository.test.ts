import { describe, it, expect, beforeEach } from 'vitest';
import { localWorkspacePackRepository } from './localWorkspacePackRepository';

describe('LocalWorkspacePackRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('projeye ve kuruma özel çalışma paketi kaydeder, kuruma bağlı paketi projeye devralır ve başlatma sayacını artırır', () => {
    const clientPack = localWorkspacePackRepository.upsertPack({
      name: 'Acme Kurum Paketi',
      client_id: 'client-1',
      project_id: null,
      default_browser: 'chrome',
      default_profile_dir: 'Profile 2',
      default_profile_label: 'Chrome · Acme (info@acme.com)',
      items: [
        { id: 'i1', kind: 'url', label: 'Portal', target: 'https://portal.acme.com' },
        { id: 'i2', kind: 'folder', label: 'Klasör', target: 'C:\\Acme' },
      ],
    });

    // Project linked to client-1 inherits client pack if it has no own pack yet
    expect(localWorkspacePackRepository.getPackForProject('proj-1', 'client-1')?.id).toBe(clientPack.id);

    // Project-specific pack overrides client pack
    const projPack = localWorkspacePackRepository.upsertPack({
      name: 'Acme Web Yenileme',
      project_id: 'proj-1',
      client_id: 'client-1',
      default_browser: 'chrome',
      default_profile_dir: 'Profile 2',
      items: [
        { id: 'i3', kind: 'file', label: 'Plan.xlsx', target: 'C:\\Acme\\Plan.xlsx' },
      ],
    });

    expect(localWorkspacePackRepository.getPackForProject('proj-1', 'client-1')?.id).toBe(projPack.id);
    expect(localWorkspacePackRepository.getPackForClient('client-1')?.id).toBe(clientPack.id);

    const launched = localWorkspacePackRepository.recordLaunch(projPack.id);
    expect(launched?.launch_count).toBe(1);
    expect(launched?.last_launched_at).toBeTruthy();
  });
});
