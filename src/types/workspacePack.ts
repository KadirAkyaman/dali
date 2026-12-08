export type WorkspaceBrowserKind = 'default' | 'chrome' | 'edge';

export type WorkspacePackItemKind =
  | 'url'
  | 'app'
  | 'folder'
  | 'file'
  | 'pc_note'
  | 'dali_note'
  | 'dali_tab'
  | 'command';

export interface BrowserProfileInfo {
  browser: 'chrome' | 'edge';
  browser_label: string;
  directory: string;
  name: string;
  email?: string | null;
  display_label: string;
}

export interface InstalledAppInfo {
  name: string;
  path: string;
  source: string;
}

export interface WorkspacePackItem {
  id: string;
  kind: WorkspacePackItemKind;
  label: string;
  target: string; // URL, app/folder/file/note path, Dali note ID, Dali tab ID, or URI/command
  enabled?: boolean; // default true
  args?: string | null; // optional CLI args for apps
  browser?: WorkspaceBrowserKind | null;
  profile_dir?: string | null;
  profile_label?: string | null;
}

export interface WorkspacePack {
  id: string;
  name: string;
  description?: string | null;
  color?: string | null;
  project_id?: string | null;
  client_id?: string | null;
  default_browser?: WorkspaceBrowserKind;
  default_profile_dir?: string | null;
  default_profile_label?: string | null;
  items: WorkspacePackItem[];
  auto_open_focus?: boolean;
  last_launched_at?: string | null;
  launch_count?: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceLaunchResult {
  opened_count: number;
  failed: { label: string; reason: string }[];
  opened_note_id?: string | null;
}

export const DALI_PACK_TABS: { id: string; label: string }[] = [
  { id: 'institution_content', label: 'Kurum İçerikleri' },
  { id: 'clients', label: 'Müşteri & Finans / Alacaklar' },
  { id: 'projects', label: 'Projeler' },
  { id: 'notes', label: 'Notlar' },
  { id: 'focus', label: 'Odaklan (Pomodoro)' },
  { id: 'today', label: 'Günlük Akış (Bugün)' },
  { id: 'calendar', label: 'Takvim' },
  { id: 'clipboard', label: 'Pano Geçmişi' },
];
