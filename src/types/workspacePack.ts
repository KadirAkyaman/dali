export type WorkspaceBrowserKind = 'default' | 'chrome' | 'edge';

export type WorkspacePackItemKind = 'url' | 'folder' | 'file' | 'dali_note';

export interface BrowserProfileInfo {
  browser: 'chrome' | 'edge';
  browser_label: string;
  directory: string;
  name: string;
  email?: string | null;
  display_label: string;
}

export interface WorkspacePackItem {
  id: string;
  kind: WorkspacePackItemKind;
  label: string;
  target: string; // URL, absolute local folder/file path, or Dali note ID
  browser?: WorkspaceBrowserKind | null;
  profile_dir?: string | null;
  profile_label?: string | null;
}

export interface WorkspacePack {
  id: string;
  name: string;
  description?: string | null;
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
