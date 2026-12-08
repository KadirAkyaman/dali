import { invoke, isTauri } from '@tauri-apps/api/core';
import {
  BrowserProfileInfo,
  InstalledAppInfo,
  WorkspaceLaunchResult,
  WorkspacePack,
  WorkspacePackItem,
} from '../types/workspacePack';
import { localWorkspacePackRepository } from '../repositories/localWorkspacePackRepository';
import { notifyMascot } from './mascotBridge';

export async function listBrowserProfiles(): Promise<BrowserProfileInfo[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<BrowserProfileInfo[]>('list_browser_profiles');
  } catch {
    return [];
  }
}

export async function listInstalledApps(): Promise<InstalledAppInfo[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<InstalledAppInfo[]>('list_installed_apps');
  } catch {
    return [];
  }
}

export async function pickWorkspaceFolder(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string | null>('pick_folder_dialog', {
      title: 'Çalışma Paketi Klasörü Seç',
    });
  } catch {
    return null;
  }
}

export async function pickWorkspaceFiles(): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('pick_files_dialog', {
      title: 'Çalışma Paketi Dosyası Seç (Excel, Word, PDF vb.)',
      filter:
        'Tüm Dosyalar (*.*)|*.*|Excel Dosyaları (*.xlsx;*.xls;*.csv)|*.xlsx;*.xls;*.csv|Belgeler (*.pdf;*.docx;*.doc;*.txt)|*.pdf;*.docx;*.doc;*.txt',
      multiselect: true,
    });
  } catch {
    return [];
  }
}

export async function pickWorkspacePcNotes(): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('pick_files_dialog', {
      title: 'PC Not Dosyası Seç (.md, .txt, .docx, .rtf vb.)',
      filter:
        'Not Dosyaları (*.md;*.txt;*.rtf;*.docx;*.one;*.org)|*.md;*.txt;*.rtf;*.docx;*.one;*.org|Tüm Dosyalar (*.*)|*.*',
      multiselect: true,
    });
  } catch {
    return [];
  }
}

export async function pickWorkspaceApps(): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('pick_files_dialog', {
      title: 'Açılacak Uygulama Seç (.exe, .lnk, .bat)',
      filter: 'Uygulamalar ve Kısayollar (*.exe;*.lnk;*.bat;*.cmd;*.appref-ms)|*.exe;*.lnk;*.bat;*.cmd;*.appref-ms|Tüm Dosyalar (*.*)|*.*',
      multiselect: true,
    });
  } catch {
    return [];
  }
}

function buildLaunchPayload(pack: WorkspacePack, items: WorkspacePackItem[]) {
  const urls: {
    label: string;
    url: string;
    browser?: string | null;
    profile_directory?: string | null;
  }[] = [];
  const folders: { label: string; path: string; args?: string | null }[] = [];
  const files: { label: string; path: string; args?: string | null }[] = [];
  const apps: { label: string; path: string; args?: string | null }[] = [];
  const commands: { label: string; path: string; args?: string | null }[] = [];
  let noteId: string | null = null;
  let daliTab: string | null = null;

  for (const item of items) {
    if (item.enabled === false) continue;

    if (item.kind === 'url') {
      const browser = item.browser || pack.default_browser || 'default';
      const profileDir =
        item.profile_dir !== undefined && item.profile_dir !== null && item.profile_dir !== ''
          ? item.profile_dir
          : pack.default_profile_dir || null;
      urls.push({
        label: item.label || item.target,
        url: item.target,
        browser,
        profile_directory: profileDir,
      });
    } else if (item.kind === 'folder') {
      folders.push({ label: item.label || item.target, path: item.target });
    } else if (item.kind === 'file' || item.kind === 'pc_note') {
      files.push({
        label: item.label || item.target,
        path: item.target,
        args: item.args || null,
      });
    } else if (item.kind === 'app') {
      apps.push({
        label: item.label || item.target,
        path: item.target,
        args: item.args || null,
      });
    } else if (item.kind === 'command') {
      commands.push({
        label: item.label || item.target,
        path: item.target,
        args: item.args || null,
      });
    } else if (item.kind === 'dali_note' && !noteId) {
      noteId = item.target;
    } else if (item.kind === 'dali_tab' && !daliTab) {
      daliTab = item.target;
    }
  }

  return { urls, folders, files, apps, commands, noteId, daliTab };
}

export async function launchWorkspacePack(pack: WorkspacePack): Promise<WorkspaceLaunchResult> {
  const { urls, folders, files, apps, commands, noteId, daliTab } = buildLaunchPayload(
    pack,
    pack.items
  );

  let openedCount = 0;
  let failed: { label: string; reason: string }[] = [];

  if (
    urls.length > 0 ||
    folders.length > 0 ||
    files.length > 0 ||
    apps.length > 0 ||
    commands.length > 0
  ) {
    if (isTauri()) {
      const res = await invoke<{ opened_count: number; failed: { label: string; reason: string }[] }>(
        'launch_workspace_pack',
        {
          request: { urls, folders, files, apps, commands },
        }
      );
      openedCount += res.opened_count;
      failed = res.failed || [];
    } else {
      for (const u of urls) {
        window.open(u.url, '_blank', 'noopener,noreferrer');
        openedCount += 1;
      }
    }
  }

  if (noteId && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:open-note', { detail: { noteId } }));
    openedCount += 1;
  } else if (daliTab && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:navigate-tab', { detail: { tab: daliTab } }));
    openedCount += 1;
  }

  if (pack.auto_open_focus && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('dali:open-focus', {
        detail: { projectId: pack.project_id || null, clientId: pack.client_id || null },
      })
    );
  }

  localWorkspacePackRepository.recordLaunch(pack.id);
  void notifyMascot('focus_started');

  return {
    opened_count: openedCount,
    failed,
    opened_note_id: noteId,
  };
}

export async function launchSingleWorkspaceItem(
  pack: WorkspacePack,
  item: WorkspacePackItem
): Promise<WorkspaceLaunchResult> {
  const singleItem: WorkspacePackItem = { ...item, enabled: true };
  const { urls, folders, files, apps, commands, noteId, daliTab } = buildLaunchPayload(pack, [
    singleItem,
  ]);
  if (noteId && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:open-note', { detail: { noteId } }));
    return { opened_count: 1, failed: [], opened_note_id: noteId };
  }
  if (daliTab && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:navigate-tab', { detail: { tab: daliTab } }));
    return { opened_count: 1, failed: [] };
  }
  if (!isTauri()) {
    if (urls[0]) window.open(urls[0].url, '_blank', 'noopener,noreferrer');
    return { opened_count: urls.length, failed: [] };
  }
  const res = await invoke<{ opened_count: number; failed: { label: string; reason: string }[] }>(
    'launch_workspace_pack',
    {
      request: { urls, folders, files, apps, commands },
    }
  );
  return {
    opened_count: res.opened_count,
    failed: res.failed || [],
  };
}
