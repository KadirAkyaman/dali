export interface ClipboardEntry {
  id: string;
  kind: 'text' | 'image';
  text: string | null;
  preview: string;
  char_count: number;
  line_count: number;
  image_path: string | null;
  width: number | null;
  height: number | null;
  pinned: boolean;
  created_at: string;
}

export interface PendingScreenCapture {
  data_url: string;
  width: number;
  height: number;
}

export interface ScreenCaptureItem {
  id: string;
  title: string;
  notes: string;
  project_id: string | null;
  section: string;
  image_path: string;
  width: number;
  height: number;
  created_at: string;
}
