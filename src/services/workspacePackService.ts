import { invoke, isTauri } from '@tauri-apps/api/core';
import {
  BrowserProfileInfo,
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
      filter: 'Tüm Dosyalar (*.*)|*.*|Excel Dosyaları (*.xlsx;*.xls;*.csv)|*.xlsx;*.xls;*.csv|Belgeler (*.pdf;*.docx;*.doc;*.txt)|*.pdf;*.docx;*.doc;*.txt',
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
  const folders: { label: string; path: string }[] = [];
  const files: { label: string; path: string }[] = [];
  let noteId: string | null = null;

  for (const item of items) {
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
    } else if (item.kind === 'file') {
      files.push({ label: item.label || item.target, path: item.target });
    } else if (item.kind === 'dali_note' && !noteId) {
      noteId = item.target;
    }
  }

  return { urls, folders, files, noteId };
}

export async function launchWorkspacePack(pack: WorkspacePack): Promise<WorkspaceLaunchResult> {
  const { urls, folders, files, noteId } = buildLaunchPayload(pack, pack.items);

  let openedCount = 0;
  let failed: { label: string; reason: string }[] = [];

  if (urls.length > 0 || folders.length > 0 || files.length > 0) {
    if (isTauri()) {
      const res = await invoke<{ opened_count: number; failed: { label: string; reason: string }[] }>(
        'launch_workspace_pack',
        {
          request: { urls, folders, files },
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
  const { urls, folders, files, noteId } = buildLaunchPayload(pack, [item]);
  if (noteId && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dali:open-note', { detail: { noteId } }));
    return { opened_count: 1, failed: [], opened_note_id: noteId };
  }
  if (!isTauri()) {
    if (urls[0]) window.open(urls[0].url, '_blank', 'noopener,noreferrer');
    return { opened_count: urls.length, failed: [] };
  }
  const res = await invoke<{ opened_count: number; failed: { label: string; reason: string }[] }>(
    'launch_workspace_pack',
    {
      request: { urls, folders, files },
    }
  );
  return {
    opened_count: res.opened_count,
    failed: res.failed || [],
  };
}
