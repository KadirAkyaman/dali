import { describe, it, expect, beforeEach } from 'vitest';
import { localWorkspacePackRepository } from './localWorkspacePackRepository';

describe('LocalWorkspacePackRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('projeye ve kuruma çoklu çalışma paketi kaydeder, kopyalar ve başlatma sayacını artırır', () => {
    const clientPack = localWorkspacePackRepository.upsertPack({
      name: 'Acme Sabah Rutini',
      client_id: 'client-1',
      project_id: null,
      default_browser: 'chrome',
      default_profile_dir: 'Profile 2',
      default_profile_label: 'Chrome · Acme (info@acme.com)',
      items: [
        { id: 'i1', kind: 'url', label: 'Portal', target: 'https://portal.acme.com', enabled: true },
        { id: 'i2', kind: 'app', label: 'Excel', target: 'C:\\Program Files\\Excel.exe', enabled: true },
        { id: 'i3', kind: 'pc_note', label: 'Müşteri Notu.md', target: 'C:\\Notes\\acme.md', enabled: true },
      ],
    });

    const clientPack2 = localWorkspacePackRepository.upsertPack({
      name: 'Acme Ay Sonu Fatura',
      client_id: 'client-1',
      project_id: null,
      items: [{ id: 'i4', kind: 'dali_tab', label: 'Alacaklar', target: 'clients', enabled: true }],
    });

    expect(localWorkspacePackRepository.getPacksForClient('client-1')).toHaveLength(2);
    expect(localWorkspacePackRepository.getPacksForProject('proj-1', 'client-1')).toHaveLength(2);

    const dup = localWorkspacePackRepository.duplicatePack(clientPack.id);
    expect(dup).not.toBeNull();
    expect(dup?.name).toContain('(Kopya)');
    expect(dup?.items).toHaveLength(3);

    const launched = localWorkspacePackRepository.recordLaunch(clientPack2.id);
    expect(launched?.launch_count).toBe(1);
    expect(launched?.last_launched_at).toBeTruthy();
  });
});
