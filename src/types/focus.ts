export type FocusMode = 'focus' | 'short_break' | 'long_break';

export interface FocusSession {
  id: string;
  task_id: string | null;
  project_id: string | null;
  client_id: string | null;
  mode: FocusMode;
  duration_minutes: number;
  started_at: string;
  completed_at: string;
  billable: boolean;
  billed_month?: string | null;
}
